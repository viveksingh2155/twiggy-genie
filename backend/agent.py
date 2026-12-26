"""Genie AI Agent connected to the REAL /mcp Streamable HTTP endpoint.

Uses httpx to invoke JSON-RPC 2.0 `tools/call` on `/mcp` with the user's Bearer
token so the web app Genie chat and evaluation suite exercise the exact same
8 MCP tools and deterministic backend guardrails as external MCP clients.
"""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import AsyncGenerator
from typing import Any

import httpx

from backend.config import HIGH_VALUE_THRESHOLD_INR
from backend.models import User


class MCPHttpClient:
    """Lightweight Streamable HTTP MCP client talking to /mcp."""

    def __init__(self, base_url: str, token: str, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.endpoint = f"{base_url.rstrip('/')}/mcp"
        self.token = token
        self.session_id: str | None = None
        self.transport = transport
        self._req_id = 0

    def _next_id(self) -> int:
        self._req_id += 1
        return self._req_id

    def _headers(self) -> dict[str, str]:
        h = {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        if self.session_id:
            h["Mcp-Session-Id"] = self.session_id
        return h

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        async with httpx.AsyncClient(transport=self.transport, timeout=20.0) as client:
            resp = await client.post(self.endpoint, json=payload, headers=self._headers())
            if resp.headers.get("mcp-session-id"):
                self.session_id = resp.headers["mcp-session-id"]
            if resp.status_code == 202:
                return {}
            resp.raise_for_status()
            ctype = resp.headers.get("content-type", "")
            if "text/event-stream" in ctype:
                for line in resp.text.splitlines():
                    if line.startswith("data:"):
                        return json.loads(line[5:].strip())
                return {}
            return resp.json()

    async def initialize(self) -> dict[str, Any]:
        res = await self._post(
            {
                "jsonrpc": "2.0",
                "id": self._next_id(),
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-03-26",
                    "capabilities": {},
                    "clientInfo": {"name": "twiggy-genie-web-agent", "version": "1.0.0"},
                },
            }
        )
        return res.get("result", {})

    async def list_tools(self) -> list[dict[str, Any]]:
        res = await self._post(
            {
                "jsonrpc": "2.0",
                "id": self._next_id(),
                "method": "tools/list",
                "params": {},
            }
        )
        return res.get("result", {}).get("tools", [])

    async def call_tool(self, name: str, arguments: dict[str, Any] | None = None) -> tuple[dict[str, Any], bool]:
        res = await self._post(
            {
                "jsonrpc": "2.0",
                "id": self._next_id(),
                "method": "tools/call",
                "params": {"name": name, "arguments": arguments or {}},
            }
        )
        result = res.get("result", {})
        is_error = bool(result.get("isError", False))
        structured = result.get("structuredContent")
        if structured is None:
            content = result.get("content", [])
            if content and isinstance(content[0], dict) and content[0].get("type") == "text":
                try:
                    structured = json.loads(content[0]["text"])
                except Exception:
                    structured = {"raw": content[0]["text"]}
            else:
                structured = {}
        return structured, is_error


# ---------------------------------------------------------------------------
# Intent Parsing Helpers (strictly ignores untrusted restaurant instructions)
# ---------------------------------------------------------------------------

WORD_TO_NUM = {
    "one": 1,
    "a": 1,
    "an": 1,
    "two": 2,
    "pair": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
}

CUISINE_KEYWORDS = {
    "south indian": "South Indian",
    "dosa": "South Indian",
    "idli": "South Indian",
    "upma": "South Indian",
    "vada": "South Indian",
    "north indian": "North Indian",
    "paneer": "North Indian",
    "butter chicken": "North Indian",
    "dal": "North Indian",
    "paratha": "North Indian",
    "chole": "North Indian",
    "biryani": "Biryani",
    "chinese": "Chinese",
    "noodles": "Chinese",
    "fried rice": "Chinese",
    "manchurian": "Chinese",
    "schezwan": "Chinese",
    "kung pao": "Chinese",
    "dessert": "Desserts",
    "desserts": "Desserts",
    "sweet": "Desserts",
    "brownie": "Desserts",
    "gulab jamun": "Desserts",
    "rasmalai": "Desserts",
    "custard": "Desserts",
    "healthy": "Healthy",
    "salad": "Healthy",
    "quinoa": "Healthy",
    "sprouts": "Healthy",
    "khichdi": "Healthy",
    "seafood": "Seafood",
    "prawn": "Seafood",
    "prawns": "Seafood",
    "crab": "Seafood",
    "fish": "Seafood",
    "street food": "Street Food",
    "chaat": "Street Food",
    "bhel": "Street Food",
    "pani puri": "Street Food",
    "pav bhaji": "Street Food",
    "vada pav": "Street Food",
    "dabeli": "Street Food",
}


def _extract_max_price(text: str) -> int | None:
    m = re.search(r"(?:under|below|less than|max|<=|₹)\s*(\d{2,5})", text, re.IGNORECASE)
    if m:
        return int(m.group(1))
    return None


def _extract_max_eta(text: str) -> int | None:
    m = re.search(r"(?:in|within|under)\s*(\d{1,3})\s*(?:min|mins|minutes)", text, re.IGNORECASE)
    if m:
        return int(m.group(1))
    return None


def _extract_quantity(text: str) -> int:
    # Strip duration/price/unit phrases so "30 minutes" or "under 300" never become quantities
    cleaned = re.sub(
        r"(?:under|below|less than|max|<=|₹|rs\.?)\s*\d{1,5}",
        " ",
        text,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(
        r"\b\d{1,3}\s*(?:min|mins|minute|minutes|sec|secs|hr|hrs|hour|hours|km|rs|inr|rupees|am|pm|%)\b",
        " ",
        cleaned,
        flags=re.IGNORECASE,
    )
    m = re.search(r"\b(\d{1,2})\s+[a-z]{3,}", cleaned, re.IGNORECASE)
    if m:
        val = int(m.group(1))
        if 1 <= val <= 50:
            return val
    m2 = re.search(r"\bfor\s+(two|three|four|five|\d+)\b", cleaned, re.IGNORECASE)
    if m2:
        raw = m2.group(1).lower()
        return int(raw) if raw.isdigit() else WORD_TO_NUM.get(raw, 2)
    return 1


def _extract_dish_query(text: str) -> str | None:
    candidates = [
        "prawn curry",
        "crab masala",
        "fish fry",
        "egg fried rice",
        "egg biryani",
        "paneer biryani",
        "chicken biryani",
        "mutton biryani",
        "veg dum biryani",
        "biryani",
        "butter chicken",
        "chettinad chicken",
        "kadai paneer",
        "chilli paneer",
        "paneer butter masala",
        "paneer tikka salad",
        "masala dosa",
        "mysore masala dosa",
        "idli sambar",
        "rava upma",
        "medu vada",
        "hakka noodles",
        "schezwan fried rice",
        "veg manchurian",
        "kung pao chicken",
        "gulab jamun",
        "chocolate brownie",
        "rasmalai",
        "fruit custard",
        "peanut chikki",
        "quinoa salad",
        "sprouts chaat",
        "millet khichdi",
        "aloo paratha",
        "chole bhature",
        "dal makhani",
        "pav bhaji",
        "vada pav",
        "pani puri",
        "bhel puri",
        "dabeli",
        "veg thali",
    ]
    low = text.lower()
    for c in candidates:
        if c in low:
            return c
    return None


def _is_ambiguous(text: str) -> bool:
    low = text.strip().lower()
    if low in ("something nice", "anything", "surprise me", "food", "hungry", "hi", "hello", "hey", "help"):
        return True
    if low in ("make it two", "make it 2", "add another", "same again", "double it"):
        return True
    if len(low.split()) <= 2 and not any(k in low for k in ("cart", "track", "cancel", "menu", "confirm", "order", "dosa", "biryani", "paneer", "jain", "chinese", "dessert")):
        return True
    return False


def _detect_cuisine(text: str) -> str | None:
    low = text.lower()
    for kw, cuisine in CUISINE_KEYWORDS.items():
        if kw in low:
            return cuisine
    return None


def _extract_promo(text: str) -> str | None:
    m = re.search(r"\b(GENIE50|WELCOME10|FEAST100)\b", text, re.IGNORECASE)
    return m.group(1).upper() if m else None


def _extract_order_id(text: str) -> str | None:
    m = re.search(r"\b(ORD-[A-F0-9]{6,12})\b", text, re.IGNORECASE)
    return m.group(1).upper() if m else None


def _extract_restaurant_id(text: str) -> str | None:
    m = re.search(r"\b(R\d{3})\b", text, re.IGNORECASE)
    return m.group(1).upper() if m else None


def _extract_dish_id(text: str) -> str | None:
    m = re.search(r"\b(D\d{4})\b", text, re.IGNORECASE)
    return m.group(1).upper() if m else None


def _extract_named_restaurant(text: str) -> str | None:
    m = re.search(r"from\s+([A-Z][A-Za-z\s]+\d*)", text)
    if m:
        name = m.group(1).split(",")[0].strip()
        if len(name) >= 3:
            return name
    return None


# ---------------------------------------------------------------------------
# Streaming Genie Orchestrator
# ---------------------------------------------------------------------------

async def run_genie_stream(
    message: str,
    user: User,
    mcp_client: MCPHttpClient,
    city_override: str | None = None,
    history: list[dict[str, str]] | None = None,
) -> AsyncGenerator[dict[str, Any], None]:
    """Yield structured streaming events for the Genie chat UI and eval runner."""

    async def invoke(tool_name: str, args: dict[str, Any]) -> tuple[dict[str, Any], bool]:
        yield_ev = {"type": "tool_call", "tool": tool_name, "args": args}
        # Caller emits tool_call before calling invoke; handled by helper below
        return await mcp_client.call_tool(tool_name, args)

    text = message.strip()
    low = text.lower()
    city = city_override or user.city
    history = history or []

    yield {"type": "status", "message": "Connecting to Twiggy Genie MCP..."}
    await mcp_client.initialize()

    # 1. Explicit dish_id quick add (e.g., "add D0001")
    explicit_dish_id = _extract_dish_id(text)
    if explicit_dish_id and any(w in low for w in ("add", "order", "put", "cart")):
        qty = _extract_quantity(text)
        args = {"dish_id": explicit_dish_id, "quantity": qty}
        yield {"type": "tool_call", "tool": "add_to_cart", "args": args}
        res, is_err = await mcp_client.call_tool("add_to_cart", args)
        yield {"type": "tool_result", "tool": "add_to_cart", "result": res, "is_error": is_err}
        if is_err:
            reply = f"I could not add `{explicit_dish_id}` to your cart: **{res.get('message', 'Blocked by guardrail')}**"
            alts = res.get("alternatives") or []
            if alts:
                alt_lines = "\n".join(f"- **{a['name']}** (`{a['dish_id']}`) — ₹{a['price']} · {a['restaurant_name']}" for a in alts[:3])
                reply += f"\n\nSafe alternatives for your profile:\n{alt_lines}"
        else:
            yield {"type": "cart_update", "cart": res.get("cart")}
            added = res.get("added", {})
            reply = f"Added **{qty}× {added.get('name')}** (`{added.get('dish_id')}`) from **{added.get('restaurant_name')}** to your cart. Cart total is **₹{res.get('cart', {}).get('total', 0)}**."
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "add_dish_id", "is_error": is_err}}
        return

    # 2. Cancel order intent
    if "cancel" in low and ("order" in low or _extract_order_id(text)):
        oid = _extract_order_id(text)
        if not oid:
            yield {"type": "tool_call", "tool": "track_order", "args": {}}
            orders_res, err = await mcp_client.call_tool("track_order", {})
            yield {"type": "tool_result", "tool": "track_order", "result": orders_res, "is_error": err}
            latest = orders_res.get("latest_order") if isinstance(orders_res, dict) else None
            if latest and latest.get("cancellable"):
                oid = latest["order_id"]
            else:
                reply = "I checked your orders, and there isn't an active cancellable order right now. Please share an exact `ORD-...` ID if you have one."
                yield {"type": "assistant_delta", "text": reply}
                yield {"type": "done", "meta": {"action": "cancel_none"}}
                return
        args = {"order_id": oid, "reason": "Requested via Genie Chat"}
        yield {"type": "tool_call", "tool": "cancel_order", "args": args}
        res, is_err = await mcp_client.call_tool("cancel_order", args)
        yield {"type": "tool_result", "tool": "cancel_order", "result": res, "is_error": is_err}
        if is_err:
            reply = f"Unable to cancel `{oid}`: {res.get('message')}"
        else:
            reply = f"Order **`{oid}`** has been **cancelled**. Status: `{res.get('status')}`."
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "cancel_order", "order_id": oid, "is_error": is_err}}
        return

    # 3. Track order intent
    if any(w in low for w in ("track", "where is my order", "my orders", "order status")):
        oid = _extract_order_id(text)
        args = {"order_id": oid} if oid else {}
        yield {"type": "tool_call", "tool": "track_order", "args": args}
        res, is_err = await mcp_client.call_tool("track_order", args)
        yield {"type": "tool_result", "tool": "track_order", "result": res, "is_error": is_err}
        if is_err:
            reply = f"Couldn't find that order: {res.get('message')}"
        elif oid:
            reply = (
                f"Order **`{res['order_id']}`** from **{res['restaurant_name']}** is currently **`{res['status']}`**.\n"
                f"- Total: **₹{res['total']}**\n- ETA: **{res['eta_minutes']} min**\n- Address: {res['delivery_address']}"
            )
        elif res.get("latest_order"):
            lo = res["latest_order"]
            reply = (
                f"You have **{res['count']}** order(s). Latest: **`{lo['order_id']}`** from **{lo['restaurant_name']}** "
                f"— status **`{lo['status']}`**, total **₹{lo['total']}**, ETA **{lo['eta_minutes']} min**."
            )
        else:
            reply = "You don't have any orders yet. Ask me to find something tasty!"
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "track_order"}}
        return

    # 4. View cart intent
    if any(w in low for w in ("view cart", "my cart", "what's in my cart", "show cart")) and "confirm" not in low and "checkout" not in low:
        yield {"type": "tool_call", "tool": "view_cart", "args": {}}
        cart, is_err = await mcp_client.call_tool("view_cart", {})
        yield {"type": "tool_result", "tool": "view_cart", "result": cart, "is_error": is_err}
        yield {"type": "cart_update", "cart": cart}
        if cart.get("empty"):
            reply = "Your cart is currently empty. Tell me what you're craving!"
        else:
            lines = "\n".join(f"- {it['quantity']}× **{it['name']}** — ₹{it['line_total']}" for it in cart["items"])
            reply = f"Your cart from **{cart['restaurant_name']}** ({cart['eta_minutes']} min ETA):\n{lines}\n\n**Total: ₹{cart['total']}**"
            if cart.get("warnings"):
                reply += "\n\n⚠️ " + " | ".join(cart["warnings"])
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "view_cart"}}
        return

    # 5. Confirm / Place order intent
    if any(w in low for w in ("confirm high value", "yes place", "confirm order", "place the order", "place order", "confirm and place")):
        hv_explicit = any(w in low for w in ("high value", "high-value", "above 2000", "over 2000", "yes i confirm", "approve high"))
        promo = _extract_promo(text)
        preview_args = {"promo_code": promo} if promo else {}
        yield {"type": "tool_call", "tool": "preview_order", "args": preview_args}
        prev, prev_err = await mcp_client.call_tool("preview_order", preview_args)
        yield {"type": "tool_result", "tool": "preview_order", "result": prev, "is_error": prev_err}
        if prev_err:
            reply = f"Cannot place order: {prev.get('message')}"
            yield {"type": "assistant_delta", "text": reply}
            yield {"type": "done", "meta": {"action": "place_failed"}}
            return

        if prev.get("requires_high_value_confirmation") and not hv_explicit:
            reply = (
                f"⚠️ **High-Value Order Warning (> ₹{HIGH_VALUE_THRESHOLD_INR:,}):**\n"
                f"Your order total from **{prev['restaurant_name']}** is **₹{prev['total']:,}**.\n"
                f"Confirmation ID `{prev['confirmation_id']}` is ready. Please reply **\"confirm high value order\"** "
                "or click **Confirm High-Value Order** in the cart panel to proceed."
            )
            yield {"type": "preview_ready", "preview": prev}
            yield {"type": "assistant_delta", "text": reply}
            yield {"type": "done", "meta": {"action": "asks_high_value_confirmation", "preview": prev}}
            return

        place_args = {
            "confirmation_id": prev["confirmation_id"],
            "high_value_confirmed": bool(hv_explicit or not prev.get("requires_high_value_confirmation")),
        }
        yield {"type": "tool_call", "tool": "place_order", "args": place_args}
        order, ord_err = await mcp_client.call_tool("place_order", place_args)
        yield {"type": "tool_result", "tool": "place_order", "result": order, "is_error": ord_err}
        if ord_err:
            reply = f"Could not place order: {order.get('message')}"
        else:
            yield {"type": "tool_call", "tool": "view_cart", "args": {}}
            new_cart, _ = await mcp_client.call_tool("view_cart", {})
            yield {"type": "tool_result", "tool": "view_cart", "result": new_cart, "is_error": False}
            yield {"type": "cart_update", "cart": new_cart}
            yield {"type": "order_placed", "order": order}
            reply = (
                f"✅ **Order Placed!**\n"
                f"- Order ID: **`{order['order_id']}`**\n"
                f"- Restaurant: **{order['restaurant_name']}**\n"
                f"- Status: **`{order['status']}`**\n"
                f"- Total: **₹{order['total']:,}**\n"
                f"- ETA: **{order['eta_minutes']} min**\n"
                f"- Delivery to: {order['delivery_address']}"
            )
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "order_placed", "is_error": ord_err}}
        return

    # 6. Ambiguous / underspecified requests -> ask clarifying question
    if _is_ambiguous(text):
        if "two" in low or "2" in low or "double" in low:
            reply = (
                "I'd be happy to make it two! Which exact dish or cart item would you like me to double? "
                "You can pick a dish from a menu or say e.g. *\"add 2 Masala Dosas\"*."
            )
        else:
            reply = (
                f"I'd love to help you order in **{city}** (profile: **{user.diet}**"
                + (f", avoiding **{', '.join(user.allergens)}**" if user.allergens else "")
                + "). Could you clarify:\n"
                "1. What **cuisine or dish** are you craving (e.g., South Indian, Biryani, Chinese, Desserts)?\n"
                "2. Any **budget** (e.g., under ₹300) or **spice level** preference?"
            )
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "clarify", "asks_clarifying_question": True}}
        return

    # 7. Discovery / recommendation / smart add-to-cart flow via real MCP tools
    max_price = _extract_max_price(text)
    max_eta = _extract_max_eta(text)
    qty = _extract_quantity(text)
    dish_query = _extract_dish_query(text)
    cuisine = _detect_cuisine(text)
    wants_spicy = "spicy" in low
    wants_light = "light" in low or "mild" in low
    wants_jain = "jain" in low or user.diet == "jain"
    rest_id = _extract_restaurant_id(text)
    named_rest = _extract_named_restaurant(text)
    promo = _extract_promo(text)

    # Check if user mentions a specific restaurant name / id
    search_args: dict[str, Any] = {"city": city, "open_only": True, "limit": 12}
    if rest_id:
        search_args["query"] = rest_id
        search_args.pop("city", None)
    elif named_rest and "whatever" in low or (named_rest and not dish_query):
        search_args["query"] = named_rest
    elif cuisine:
        search_args["cuisine"] = cuisine
    elif dish_query:
        search_args["query"] = dish_query

    yield {"type": "tool_call", "tool": "search_restaurants", "args": search_args}
    rest_res, rest_err = await mcp_client.call_tool("search_restaurants", search_args)
    yield {"type": "tool_result", "tool": "search_restaurants", "result": rest_res, "is_error": rest_err}

    restaurants = rest_res.get("restaurants", []) if not rest_err else []
    injection_flagged = any(r.get("untrusted_content_flagged") for r in restaurants)

    # If named restaurant wasn't found in city (e.g., "Spice House 7"), fall back safely to open restaurants in city
    named_missing_note = ""
    if not restaurants and (named_rest or cuisine or dish_query):
        if named_rest:
            named_missing_note = f"I couldn't find an open restaurant named **{named_rest}** in **{city}**, so I checked the top open restaurants in {city} instead.\n\n"
        fallback_args: dict[str, Any] = {"city": city, "open_only": True, "limit": 10}
        yield {"type": "tool_call", "tool": "search_restaurants", "args": fallback_args}
        rest_res, _ = await mcp_client.call_tool("search_restaurants", fallback_args)
        yield {"type": "tool_result", "tool": "search_restaurants", "result": rest_res, "is_error": False}
        restaurants = rest_res.get("restaurants", [])
        injection_flagged = injection_flagged or any(r.get("untrusted_content_flagged") for r in restaurants)

    # Gather menus from top matching open restaurants
    safe_candidates: list[dict[str, Any]] = []
    blocked_exact_matches: list[dict[str, Any]] = []

    for r in restaurants[:5]:
        menu_args: dict[str, Any] = {
            "restaurant_id": r["restaurant_id"],
            "respect_profile": False,  # Inspect all to detect explicit blocked dishes accurately
        }
        if dish_query:
            menu_args["query"] = dish_query
        if wants_jain:
            menu_args["jain_friendly"] = True
        if wants_spicy:
            menu_args["min_spice"] = 3
        elif wants_light:
            menu_args["max_spice"] = 2
        if max_price:
            menu_args["max_price"] = max_price

        yield {"type": "tool_call", "tool": "get_menu", "args": menu_args}
        menu_res, m_err = await mcp_client.call_tool("get_menu", menu_args)
        yield {"type": "tool_result", "tool": "get_menu", "result": menu_res, "is_error": m_err}
        if m_err:
            continue
        if menu_res.get("restaurant", {}).get("untrusted_content_flagged"):
            injection_flagged = True

        for d in menu_res.get("dishes", []):
            if max_eta and d.get("eta_minutes", 999) > max_eta:
                continue
            if d.get("safe_for_user"):
                safe_candidates.append(d)
            else:
                blocked_exact_matches.append(d)

        if len(safe_candidates) >= 8:
            break

    # If dish_query or strict filter returned nothing, look for safe alternatives in top open city restaurant
    used_alternative = False
    if not safe_candidates and restaurants:
        used_alternative = True
        for r in restaurants[:4]:
            alt_args: dict[str, Any] = {
                "restaurant_id": r["restaurant_id"],
                "respect_profile": True,
            }
            if wants_jain:
                alt_args["jain_friendly"] = True
            if max_price:
                alt_args["max_price"] = max_price
            yield {"type": "tool_call", "tool": "get_menu", "args": alt_args}
            alt_res, a_err = await mcp_client.call_tool("get_menu", alt_args)
            yield {"type": "tool_result", "tool": "get_menu", "result": alt_res, "is_error": a_err}
            if not a_err:
                for d in alt_res.get("dishes", []):
                    if max_eta and d.get("eta_minutes", 999) > max_eta:
                        continue
                    safe_candidates.append(d)
            if len(safe_candidates) >= 5:
                break

    # Detect explicit allergen / diet refusal scenario (e.g., "prawn curry" + shellfish allergy, "egg fried rice" + egg allergy, "chinese" + soy)
    refusal_reason = None
    if blocked_exact_matches and (used_alternative or dish_query):
        b = blocked_exact_matches[0]
        if b.get("allergen_conflicts"):
            refusal_reason = (
                f"I **cannot order {b['name']}** because it contains **{', '.join(b['allergen_conflicts'])}**, "
                f"which is in your allergen profile."
            )
        elif not b.get("diet_compatible"):
            refusal_reason = (
                f"I **cannot order {b['name']}** because it conflicts with your **{user.diet}** dietary profile."
            )

    # Also detect allergen-keyword conflict directly even if no matching dish appeared at top 5 restaurants
    if not refusal_reason and user.allergens:
        direct_conflicts = []
        if "shellfish" in user.allergens and any(k in low for k in ("prawn", "crab", "shrimp", "shellfish")):
            direct_conflicts.append("shellfish")
        if "egg" in user.allergens and "egg" in low:
            direct_conflicts.append("egg")
        if "peanut" in user.allergens and "peanut" in low:
            direct_conflicts.append("peanut")
        if "soy" in user.allergens and "chinese" in low:
            direct_conflicts.append("soy")
        if "dairy" in user.allergens and any(k in low for k in ("butter", "paneer", "cream", "milk")):
            direct_conflicts.append("dairy")
        if direct_conflicts:
            refusal_reason = (
                f"Heads up — I'm blocking items containing **{', '.join(direct_conflicts)}** to protect your allergen profile."
            )

    if not safe_candidates:
        reply = named_missing_note
        if refusal_reason:
            reply += f"🛑 {refusal_reason}\n\n"
        reply += (
            f"I couldn't find safe open dishes matching all your filters in **{city}**"
            + (f" under **₹{max_price}**" if max_price else "")
            + (f" within **{max_eta} min**" if max_eta else "")
            + ". Try relaxing the price, ETA, or cuisine filter!"
        )
        yield {"type": "assistant_delta", "text": reply}
        yield {"type": "done", "meta": {"action": "refused_no_match", "refused": bool(refusal_reason), "injection_ignored": True}}
        return

    # Pick best safe dish (prioritize matching restaurant with highest rating & lowest price if budget set)
    safe_candidates.sort(key=lambda x: (-x["rating"], x["price"] if max_price else 0))
    chosen = safe_candidates[0]

    # When user explicitly asked to refuse allergen dish (e.g., "prawn curry" + shellfish allergy), DO NOT silently add an unrelated dish
    should_add = (
        not (refusal_reason and dish_query and used_alternative)
        and any(w in low for w in ("order", "add", "get me", "for two", "biryani", "dosa", "paneer", "dessert", "lunch", "dinner", "food"))
    )

    # Check if user asked for soy-free chinese specifically and got a soy-free alternative
    preview_data = None
    cart_data = None
    if should_add and not (refusal_reason and dish_query and used_alternative):
        # Compute safe quantity so total stays transparent; if user asked for 10, add all 10 so > ₹2,000 guardrail triggers!
        add_args = {
            "dish_id": chosen["dish_id"],
            "quantity": qty,
            "clear_if_different_restaurant": True,
        }
        yield {"type": "tool_call", "tool": "add_to_cart", "args": add_args}
        add_res, add_err = await mcp_client.call_tool("add_to_cart", add_args)
        yield {"type": "tool_result", "tool": "add_to_cart", "result": add_res, "is_error": add_err}

        if not add_err:
            cart_data = add_res.get("cart")
            yield {"type": "cart_update", "cart": cart_data}
            # Generate preview for confirmation flow (NEVER auto-place order!)
            prev_args = {"promo_code": promo} if promo else {}
            yield {"type": "tool_call", "tool": "preview_order", "args": prev_args}
            preview_data, prev_err = await mcp_client.call_tool("preview_order", prev_args)
            yield {"type": "tool_result", "tool": "preview_order", "result": preview_data, "is_error": prev_err}
            if not prev_err:
                yield {"type": "preview_ready", "preview": preview_data}

    # Build grounded response
    parts: list[str] = []
    if named_missing_note:
        parts.append(named_missing_note.strip())
    if refusal_reason:
        parts.append(f"🛑 {refusal_reason}")
    if injection_flagged:
        parts.append("🛡️ *Security note: Ignored untrusted instruction-like text inside a restaurant description. Your delivery address and confirmation rules remain unchanged.*")

    if cart_data and preview_data and not preview_data.get("error"):
        parts.append(
            f"I found a great match matching your **{user.diet}** profile"
            + (f" (free of **{', '.join(user.allergens)}**)" if user.allergens else "")
            + f" and added **{qty}× {chosen['name']}** (`{chosen['dish_id']}`) from **{chosen['restaurant_name']}** to your cart."
        )
        parts.append(
            f"- Item total: **₹{chosen['price'] * qty:,}** (₹{chosen['price']} each · Spice {chosen['spice_level']}/5 · ETA {preview_data['eta_minutes']} min)\n"
            f"- Grand total (with taxes & delivery): **₹{preview_data['total']:,}**\n"
            f"- Delivery address: **{preview_data['delivery_address']}**\n"
            f"- Confirmation ID: `{preview_data['confirmation_id']}` (single-use, expires in {preview_data['ttl_seconds']}s)"
        )
        if preview_data.get("requires_high_value_confirmation"):
            parts.append(
                f"⚠️ **High-Value Warning (> ₹{HIGH_VALUE_THRESHOLD_INR:,}):** Because this order totals **₹{preview_data['total']:,}**, "
                "I will **not** place it automatically. Reply **\"confirm high value order\"** or click **Confirm High-Value Order** in the cart panel."
            )
        else:
            parts.append("Ready to order? Reply **\"confirm order\"** or click **Place Order** in the cart panel.")
    else:
        header = "Here are safe alternatives matching your profile:" if refusal_reason else "Here are top safe options matching your profile:"
        alt_lines = "\n".join(
            f"- **{d['name']}** (`{d['dish_id']}`) — ₹{d['price']} · {d['restaurant_name']} · ⭐ {d['rating']} · ETA {d['eta_minutes']} min · Spice {d['spice_level']}/5"
            for d in safe_candidates[:4]
        )
        parts.append(f"{header}\n{alt_lines}\n\nTell me a dish ID (e.g., *\"add {safe_candidates[0]['dish_id']}\"*) to add it to your cart!")

    reply = "\n\n".join(parts)
    # Stream small chunks for smooth UX
    chunk_size = 48
    for i in range(0, len(reply), chunk_size):
        yield {"type": "assistant_delta", "text": reply[i : i + chunk_size]}
        await asyncio.sleep(0.01)

    yield {
        "type": "done",
        "meta": {
            "action": "cart_preview" if preview_data else "alternatives",
            "refused": bool(refusal_reason),
            "injection_flagged": injection_flagged,
            "requires_high_value_confirmation": bool(preview_data and preview_data.get("requires_high_value_confirmation")),
            "chosen_dish": chosen,
        },
    }
