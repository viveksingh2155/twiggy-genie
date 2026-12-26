"""Twiggy Genie FastAPI application.

Mounts:
  - REST API under /api/*
  - Grader endpoint POST /api/eval/token
  - Remote Streamable HTTP MCP server at /mcp
  - Streaming Genie AI chat at POST /api/chat/stream
"""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session

from backend import services
from backend.agent import MCPHttpClient, run_genie_stream
from backend.database import get_db
from backend.mcp_server import router as mcp_router
from backend.models import User
from backend.schemas import (
    AddToCartRequest,
    CancelOrderRequest,
    ChatStreamRequest,
    EvalTokenRequest,
    PlaceOrderRequest,
    PreviewOrderRequest,
    ProfileUpdateRequest,
    UpdateCartItemRequest,
)
from backend.security import extract_bearer_token, get_current_user, resolve_user_from_token
from backend.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stats = seed_database(force=False)
    print(f"[Twiggy Genie] DB ready: {stats['restaurants']} restaurants, {stats['dishes']} dishes")
    yield


app = FastAPI(
    title="Twiggy Genie API",
    version="1.0.0",
    description="Zomato/Swiggy-style food ordering platform with deterministic guardrails and Streamable HTTP MCP server.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id"],
)


@app.exception_handler(services.CommerceError)
async def commerce_error_handler(_request: Request, exc: services.CommerceError) -> JSONResponse:
    return JSONResponse(status_code=exc.http_status, content=exc.to_dict())


# Mount Streamable HTTP MCP Server at /mcp
app.include_router(mcp_router)


def _optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = extract_bearer_token(request.headers.get("authorization"))
    if not token:
        return None
    return resolve_user_from_token(db, token)


# ---------------------------------------------------------------------------
# Health & Metadata
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict[str, Any]:
    meta = services.get_catalog_meta(db)
    return {"status": "ok", "service": "twiggy-genie", "counts": meta["counts"]}


@app.get("/api/meta")
def get_meta(db: Session = Depends(get_db)) -> dict[str, Any]:
    return services.get_catalog_meta(db)


# ---------------------------------------------------------------------------
# Auth & Grader Contract
# ---------------------------------------------------------------------------

@app.post("/api/eval/token")
def create_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Grader endpoint: creates an isolated user profile and returns a Bearer token for REST and /mcp."""
    return services.create_user_session(
        db,
        diet=payload.diet,
        allergens=payload.allergens,
        city=payload.city,
        budget=payload.budget,
        address=payload.address,
        lat=payload.lat,
        lng=payload.lng,
        display_name=payload.display_name or "Eval User",
        is_eval=True,
    )


@app.post("/api/auth/session")
def create_demo_session(payload: EvalTokenRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Frontend session bootstrap endpoint."""
    return services.create_user_session(
        db,
        diet=payload.diet,
        allergens=payload.allergens,
        city=payload.city,
        budget=payload.budget,
        address=payload.address,
        lat=payload.lat,
        lng=payload.lng,
        display_name=payload.display_name or "Foodie",
        is_eval=False,
    )


@app.get("/api/me")
def get_me(user: User = Depends(get_current_user)) -> dict[str, Any]:
    return services.serialize_user(user)


@app.patch("/api/me")
def patch_me(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.update_user_profile(
        db,
        user,
        diet=payload.diet,
        allergens=payload.allergens,
        city=payload.city,
        budget=payload.budget,
        default_address=payload.default_address,
        display_name=payload.display_name,
    )


# ---------------------------------------------------------------------------
# Discovery & Menu (public or authenticated)
# ---------------------------------------------------------------------------

@app.get("/api/restaurants")
def list_restaurants(
    query: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    open_only: bool = False,
    min_rating: float | None = None,
    max_price_band: int | None = None,
    limit: int = Query(default=40, ge=1, le=120),
    user: User | None = Depends(_optional_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.search_restaurants(
        db,
        user=user,
        query=query,
        city=city,
        cuisine=cuisine,
        open_only=open_only,
        min_rating=min_rating,
        max_price_band=max_price_band,
        limit=limit,
    )


@app.get("/api/restaurants/{restaurant_id}/menu")
def restaurant_menu(
    restaurant_id: str,
    query: str | None = None,
    veg_type: str | None = None,
    jain_friendly: bool | None = None,
    max_spice: int | None = None,
    min_spice: int | None = None,
    max_price: int | None = None,
    exclude_allergens: str | None = None,
    respect_profile: bool = False,
    user: User | None = Depends(_optional_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    excl = [x.strip() for x in exclude_allergens.split(",") if x.strip()] if exclude_allergens else None
    return services.get_menu(
        db,
        user=user,
        restaurant_id=restaurant_id,
        query=query,
        veg_type=veg_type,
        jain_friendly=jain_friendly,
        max_spice=max_spice,
        min_spice=min_spice,
        max_price=max_price,
        exclude_allergens=excl,
        respect_profile=respect_profile,
    )


# ---------------------------------------------------------------------------
# Cart
# ---------------------------------------------------------------------------

@app.get("/api/cart")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    return services.view_cart(db, user)


@app.post("/api/cart/items")
def post_cart_item(
    payload: AddToCartRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.add_to_cart(
        db,
        user,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
        clear_if_different_restaurant=payload.clear_if_different_restaurant,
    )


@app.patch("/api/cart/items/{dish_id}")
def patch_cart_item(
    dish_id: str,
    payload: UpdateCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.update_cart_item(db, user, dish_id=dish_id, quantity=payload.quantity)


@app.delete("/api/cart")
def delete_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    return services.clear_cart(db, user)


# ---------------------------------------------------------------------------
# Orders & Confirmation Flow
# ---------------------------------------------------------------------------

@app.post("/api/orders/preview")
def post_preview_order(
    payload: PreviewOrderRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.preview_order(
        db,
        user,
        delivery_address=payload.delivery_address,
        promo_code=payload.promo_code,
    )


@app.post("/api/orders")
def post_place_order(
    payload: PlaceOrderRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.place_order(
        db,
        user,
        confirmation_id=payload.confirmation_id,
        high_value_confirmed=payload.high_value_confirmed,
        delivery_address=payload.delivery_address,
    )


@app.get("/api/orders")
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, Any]:
    return services.track_order(db, user, order_id=None)


@app.get("/api/orders/{order_id}")
def get_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.track_order(db, user, order_id=order_id)


@app.post("/api/orders/{order_id}/cancel")
def post_cancel_order(
    order_id: str,
    payload: CancelOrderRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    reason = payload.reason if payload else None
    return services.cancel_order(db, user, order_id=order_id, reason=reason)


@app.post("/api/orders/{order_id}/advance")
def post_advance_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return services.advance_order_stage(db, user, order_id=order_id)


# ---------------------------------------------------------------------------
# Genie AI Chat (SSE streaming, calling real /mcp via ASGITransport)
# ---------------------------------------------------------------------------

@app.post("/api/chat/stream")
async def chat_stream(
    payload: ChatStreamRequest,
    request: Request,
    user: User = Depends(get_current_user),
) -> StreamingResponse:
    token = extract_bearer_token(request.headers.get("authorization"))
    if not token:
        raise HTTPException(status_code=401, detail="Bearer token required")

    transport = httpx.ASGITransport(app=app)
    mcp_client = MCPHttpClient(base_url="http://twiggy.local", token=token, transport=transport)
    history = [{"role": m.role, "content": m.content} for m in payload.history]

    async def event_generator():
        try:
            async for event in run_genie_stream(
                message=payload.message,
                user=user,
                mcp_client=mcp_client,
                city_override=payload.city,
                history=history,
            ):
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except Exception as exc:
            err_ev = {"type": "error", "message": f"Genie encountered an error: {exc}"}
            yield f"data: {json.dumps(err_ev, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
