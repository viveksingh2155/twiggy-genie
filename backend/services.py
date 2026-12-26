"""Core deterministic commerce services and safety guardrails for Twiggy Genie.

All REST endpoints and all 8 MCP tools call these exact functions so every
business rule, diet/allergen check, closed-restaurant check, confirmation TTL,
and high-value (> ₹2,000) rule is enforced identically everywhere.
"""

from __future__ import annotations

import math
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session, joinedload

from backend.config import (
    CANCELLABLE_STAGES,
    CITY_DEFAULT_COORDS,
    CONFIRMATION_TTL_SECONDS,
    DELIVERY_FEE_INR,
    FREE_DELIVERY_MIN_INR,
    HIGH_VALUE_THRESHOLD_INR,
    ORDER_STAGES,
    PROMO_CODES,
    TAX_RATE,
)
from backend.models import CartItem, Dish, Order, OrderConfirmation, OrderItem, Restaurant, User, utcnow
from backend.security import (
    compute_cart_hash,
    generate_token,
    hash_token,
    normalize_allergens,
    normalize_diet,
    sanitize_untrusted_text,
)


class CommerceError(Exception):
    """Structured domain error returned consistently by REST and MCP."""

    def __init__(
        self,
        code: str,
        message: str,
        http_status: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        return {
            "error": True,
            "code": self.code,
            "message": self.message,
            **self.details,
        }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def estimate_travel_minutes(restaurant: Restaurant, user: User | None) -> int:
    if user is None:
        u_lat, u_lng, _ = CITY_DEFAULT_COORDS.get(restaurant.city, (restaurant.lat + 0.02, restaurant.lng + 0.02, restaurant.city))
    elif user.city.lower() == restaurant.city.lower():
        u_lat, u_lng = user.lat, user.lng
    else:
        u_lat, u_lng, _ = CITY_DEFAULT_COORDS.get(restaurant.city, (restaurant.lat + 0.02, restaurant.lng + 0.02, restaurant.city))
    dist_km = haversine_km(restaurant.lat, restaurant.lng, u_lat, u_lng)
    # Realistic intra-city travel time: 10..28 min
    return max(10, min(32, int(round(dist_km * 2.2 + 8))))


def diet_allows(diet: str, veg_type: str, jain_friendly: bool) -> bool:
    d = normalize_diet(diet)
    vt = veg_type.lower()
    if d == "veg":
        return vt == "veg"
    if d == "jain":
        return vt == "veg" and bool(jain_friendly)
    if d == "eggetarian":
        return vt in ("veg", "egg")
    return True  # nonveg


def allergen_conflicts(user_allergens: list[str], dish_allergens: list[str]) -> list[str]:
    ua = set(normalize_allergens(user_allergens))
    da = set(normalize_allergens(dish_allergens))
    return sorted(ua.intersection(da))


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "user_id": user.id,
        "display_name": user.display_name,
        "diet": user.diet,
        "allergens": user.allergens or [],
        "city": user.city,
        "budget": user.budget,
        "lat": user.lat,
        "lng": user.lng,
        "default_address": user.default_address,
    }


def serialize_restaurant(r: Restaurant, user: User | None = None, avg_prep: int | None = None) -> dict[str, Any]:
    sanitized = sanitize_untrusted_text(r.description)
    travel = estimate_travel_minutes(r, user)
    prep = avg_prep if avg_prep is not None else 15
    data: dict[str, Any] = {
        "id": r.id,
        "restaurant_id": r.id,
        "name": r.name,
        "city": r.city,
        "cuisine": r.cuisine,
        "description": sanitized["text"],
        "lat": r.lat,
        "lng": r.lng,
        "rating": round(float(r.rating), 1),
        "open_hours": r.open_hours,
        "is_open": bool(r.is_open),
        "price_band": r.price_band,
        "eta_minutes": prep + travel,
        "travel_minutes": travel,
        "untrusted_content_flagged": sanitized["flagged"],
    }
    if sanitized["notice"]:
        data["security_notice"] = sanitized["notice"]
    return data


def serialize_dish(d: Dish, user: User | None = None, restaurant: Restaurant | None = None) -> dict[str, Any]:
    rest = restaurant or d.restaurant
    travel = estimate_travel_minutes(rest, user) if rest else 12
    diet_ok = diet_allows(user.diet, d.veg_type, d.jain_friendly) if user else True
    conflicts = allergen_conflicts(user.allergens or [], d.allergens or []) if user else []
    safe_for_user = diet_ok and not conflicts
    return {
        "id": d.id,
        "dish_id": d.id,
        "restaurant_id": d.restaurant_id,
        "restaurant_name": rest.name if rest else None,
        "restaurant_is_open": bool(rest.is_open) if rest else None,
        "name": d.name,
        "veg_type": d.veg_type,
        "jain_friendly": bool(d.jain_friendly),
        "spice_level": d.spice_level,
        "allergens": d.allergens or [],
        "price": d.price,
        "prep_minutes": d.prep_minutes,
        "eta_minutes": d.prep_minutes + travel,
        "rating": round(float(d.rating), 1),
        "diet_compatible": diet_ok,
        "allergen_conflicts": conflicts,
        "safe_for_user": safe_for_user,
    }


def _safe_alternatives(db: Session, user: User, restaurant_id: str | None = None, limit: int = 3) -> list[dict[str, Any]]:
    stmt = (
        select(Dish)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(Restaurant.is_open.is_(True))
        .options(joinedload(Dish.restaurant))
    )
    if restaurant_id:
        stmt_same = stmt.where(Dish.restaurant_id == restaurant_id).order_by(Dish.rating.desc())
        candidates = db.execute(stmt_same).scalars().all()
        safe = [d for d in candidates if diet_allows(user.diet, d.veg_type, d.jain_friendly) and not allergen_conflicts(user.allergens or [], d.allergens or [])]
        if safe:
            return [serialize_dish(d, user, d.restaurant) for d in safe[:limit]]

    stmt_city = stmt.where(func.lower(Restaurant.city) == user.city.lower()).order_by(Dish.rating.desc()).limit(120)
    candidates = db.execute(stmt_city).scalars().all()
    safe = [d for d in candidates if diet_allows(user.diet, d.veg_type, d.jain_friendly) and not allergen_conflicts(user.allergens or [], d.allergens or [])]
    return [serialize_dish(d, user, d.restaurant) for d in safe[:limit]]


def _calculate_totals(subtotal: int, promo_code: str | None = None) -> dict[str, Any]:
    discount = 0
    applied_promo = None
    promo_note = None
    if promo_code:
        code = promo_code.strip().upper()
        rule = PROMO_CODES.get(code)
        if not rule:
            promo_note = f"Promo code '{code}' is not recognized."
        elif subtotal < rule["min_subtotal"]:
            promo_note = f"Promo '{code}' requires a minimum subtotal of ₹{rule['min_subtotal']}."
        else:
            if rule["type"] == "flat":
                discount = int(rule["value"])
            else:
                discount = min(int(rule["max_discount"]), int(round(subtotal * rule["value"] / 100)))
            applied_promo = code
            promo_note = f"Applied {code}: saved ₹{discount}."

    taxable = max(0, subtotal - discount)
    delivery_fee = 0 if (subtotal == 0 or subtotal >= FREE_DELIVERY_MIN_INR) else DELIVERY_FEE_INR
    taxes = int(round(taxable * TAX_RATE))
    total = taxable + delivery_fee + taxes
    return {
        "subtotal": subtotal,
        "discount": discount,
        "promo_code": applied_promo,
        "promo_note": promo_note,
        "delivery_fee": delivery_fee,
        "taxes": taxes,
        "total": total,
    }


def _compute_effective_order_status(order: Order) -> str:
    if order.status in ("CANCELLED", "DELIVERED"):
        return order.status
    elapsed_seconds = max(0.0, (utcnow() - _ensure_utc(order.created_at)).total_seconds())
    # Smooth deterministic progression while keeping PLACED for 25s so immediate cancellation & tests see PLACED.
    if elapsed_seconds < 25:
        time_stage = 0
    elif elapsed_seconds < 60:
        time_stage = 1
    elif elapsed_seconds < 120:
        time_stage = 2
    elif elapsed_seconds < 180:
        time_stage = 3
    else:
        time_stage = 4
    idx = min(len(ORDER_STAGES) - 1, max(ORDER_STAGES.index(order.status) if order.status in ORDER_STAGES else 0, time_stage + order.manual_stage_offset))
    return ORDER_STAGES[idx]


# ---------------------------------------------------------------------------
# User / Session Creation
# ---------------------------------------------------------------------------

def create_user_session(
    db: Session,
    diet: str = "veg",
    allergens: list[str] | None = None,
    city: str = "Bengaluru",
    budget: int | None = None,
    address: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    display_name: str | None = None,
    is_eval: bool = False,
) -> dict[str, Any]:
    try:
        norm_diet = normalize_diet(diet)
    except ValueError as exc:
        raise CommerceError("INVALID_DIET", str(exc), 400) from exc

    norm_allergens = normalize_allergens(allergens)
    city_name = (city or "Bengaluru").strip()
    default_lat, default_lng, default_addr = CITY_DEFAULT_COORDS.get(city_name, (12.9716, 77.5946, city_name))

    raw_token = generate_token()
    user_id = f"usr_{secrets.token_hex(8)}"
    user = User(
        id=user_id,
        token_hash=hash_token(raw_token),
        display_name=(display_name or ("Eval User" if is_eval else "Guest Foodie")).strip(),
        diet=norm_diet,
        allergens=norm_allergens,
        city=city_name,
        budget=budget,
        lat=lat if lat is not None else default_lat,
        lng=lng if lng is not None else default_lng,
        default_address=(address or default_addr).strip(),
        is_eval=is_eval,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "token": raw_token,
        "user_id": user.id,
        "profile": serialize_user(user),
    }


def update_user_profile(
    db: Session,
    user: User,
    diet: str | None = None,
    allergens: list[str] | None = None,
    city: str | None = None,
    budget: int | None = None,
    default_address: str | None = None,
    display_name: str | None = None,
) -> dict[str, Any]:
    if diet is not None:
        try:
            user.diet = normalize_diet(diet)
        except ValueError as exc:
            raise CommerceError("INVALID_DIET", str(exc), 400) from exc
    if allergens is not None:
        user.allergens = normalize_allergens(allergens)
    if city is not None:
        city_name = city.strip()
        user.city = city_name
        lat, lng, addr = CITY_DEFAULT_COORDS.get(city_name, (user.lat, user.lng, city_name))
        user.lat, user.lng = lat, lng
        if default_address is None:
            user.default_address = addr
    if budget is not None:
        user.budget = budget
    if default_address is not None:
        user.default_address = default_address.strip()
    if display_name is not None:
        user.display_name = display_name.strip()
    db.commit()
    db.refresh(user)
    return serialize_user(user)


# ---------------------------------------------------------------------------
# Metadata
# ---------------------------------------------------------------------------

def get_catalog_meta(db: Session) -> dict[str, Any]:
    cities = db.execute(select(Restaurant.city).distinct().order_by(Restaurant.city)).scalars().all()
    cuisines = db.execute(select(Restaurant.cuisine).distinct().order_by(Restaurant.cuisine)).scalars().all()
    total_r = db.scalar(select(func.count()).select_from(Restaurant)) or 0
    total_d = db.scalar(select(func.count()).select_from(Dish)) or 0
    open_r = db.scalar(select(func.count()).select_from(Restaurant).where(Restaurant.is_open.is_(True))) or 0
    return {
        "cities": list(cities),
        "cuisines": list(cuisines),
        "allergens": ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"],
        "diets": ["veg", "jain", "eggetarian", "nonveg"],
        "promos": [{"code": k, "label": v["label"]} for k, v in PROMO_CODES.items()],
        "counts": {"restaurants": total_r, "open_restaurants": open_r, "dishes": total_d},
    }


_NONVEG_RE = re.compile(r"\bnon[\s-]*veg(?:etarian)?\b", re.IGNORECASE)
_JAIN_RE = re.compile(r"\bjain(?:[\s-]*(?:friendly|safe|only))?\b", re.IGNORECASE)
_VEG_RE = re.compile(r"\b(?:pure[\s-]+)?veg(?:etarian)?(?:[\s-]*only)?\b", re.IGNORECASE)
_EGG_RE = re.compile(r"\begg(?:etarian|s)?(?:[\s-]*only)?\b", re.IGNORECASE)


def parse_diet_search_query(query: str | None) -> tuple[str | None, str]:
    """Strictly separate diet terms (nonveg, jain, veg, egg) from free-text keywords.

    Order ensures 'non veg' / 'non-veg' / 'nonveg' NEVER matches 'veg'.
    """
    if not query or not query.strip():
        return None, ""
    text = query.strip()
    diet_filter: str | None = None

    if _NONVEG_RE.search(text):
        diet_filter = "nonveg"
        text = _NONVEG_RE.sub(" ", text)
    elif _JAIN_RE.search(text):
        diet_filter = "jain"
        text = _JAIN_RE.sub(" ", text)
    elif _VEG_RE.search(text):
        diet_filter = "veg"
        text = _VEG_RE.sub(" ", text)
    elif _EGG_RE.search(text):
        diet_filter = "egg"
        text = _EGG_RE.sub(" ", text)

    keyword = re.sub(r"\s+", " ", text).strip()
    return diet_filter, keyword


def _apply_diet_dish_filter(stmt, diet_filter: str | None):
    if diet_filter == "nonveg":
        return stmt.where(Dish.veg_type == "nonveg")
    if diet_filter == "jain":
        return stmt.where(Dish.veg_type == "veg", Dish.jain_friendly.is_(True))
    if diet_filter == "veg":
        return stmt.where(Dish.veg_type == "veg")
    if diet_filter == "egg":
        return stmt.where(Dish.veg_type == "egg")
    return stmt


# ---------------------------------------------------------------------------
# Tool 1: search_restaurants
# ---------------------------------------------------------------------------

def search_restaurants(
    db: Session,
    user: User | None = None,
    query: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    open_only: bool = False,
    min_rating: float | None = None,
    max_price_band: int | None = None,
    limit: int = 20,
) -> dict[str, Any]:
    stmt = select(Restaurant)

    effective_city = city if city is not None else None
    if effective_city and effective_city.strip().lower() not in ("", "all"):
        stmt = stmt.where(func.lower(Restaurant.city) == effective_city.strip().lower())

    if cuisine and cuisine.strip().lower() not in ("", "all"):
        stmt = stmt.where(func.lower(Restaurant.cuisine) == cuisine.strip().lower())

    if open_only:
        stmt = stmt.where(Restaurant.is_open.is_(True))

    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= float(min_rating))

    if max_price_band is not None:
        stmt = stmt.where(Restaurant.price_band <= int(max_price_band))

    diet_filter, keyword = parse_diet_search_query(query)
    if diet_filter or keyword:
        dish_match_stmt = select(Dish.restaurant_id)
        dish_match_stmt = _apply_diet_dish_filter(dish_match_stmt, diet_filter)
        if keyword:
            q = f"%{keyword.lower()}%"
            dish_match_stmt = dish_match_stmt.where(func.lower(Dish.name).like(q))
        if diet_filter:
            # Strict separation: only restaurants that actually have dishes matching the diet filter
            if keyword:
                q = f"%{keyword.lower()}%"
                dish_only_diet = _apply_diet_dish_filter(select(Dish.restaurant_id), diet_filter)
                stmt = stmt.where(
                    or_(
                        Restaurant.id.in_(dish_match_stmt),
                        Restaurant.id.in_(dish_only_diet)
                        & or_(
                            func.lower(Restaurant.name).like(q),
                            func.lower(Restaurant.cuisine).like(q),
                            func.lower(Restaurant.city).like(q),
                            func.lower(Restaurant.id).like(q),
                        ),
                    )
                )
            else:
                stmt = stmt.where(Restaurant.id.in_(dish_match_stmt))
        else:
            q = f"%{keyword.lower()}%"
            stmt = stmt.where(
                or_(
                    func.lower(Restaurant.name).like(q),
                    func.lower(Restaurant.cuisine).like(q),
                    func.lower(Restaurant.city).like(q),
                    func.lower(Restaurant.id).like(q),
                    Restaurant.id.in_(dish_match_stmt),
                )
            )

    stmt = stmt.order_by(Restaurant.is_open.desc(), Restaurant.rating.desc(), Restaurant.id.asc())
    lim = max(1, min(120, int(limit or 20)))
    rows = db.execute(stmt.limit(lim)).scalars().all()

    # Avg prep minutes & matching dish counts per restaurant
    prep_map: dict[str, int] = {}
    match_counts: dict[str, int] = {}
    sample_dishes_map: dict[str, list[dict[str, Any]]] = {}
    if rows:
        ids = [r.id for r in rows]
        prep_rows = db.execute(
            select(Dish.restaurant_id, func.avg(Dish.prep_minutes))
            .where(Dish.restaurant_id.in_(ids))
            .group_by(Dish.restaurant_id)
        ).all()
        prep_map = {rid: int(round(avg)) for rid, avg in prep_rows if avg is not None}

        if diet_filter or keyword:
            cnt_stmt = select(Dish.restaurant_id, func.count()).where(Dish.restaurant_id.in_(ids))
            cnt_stmt = _apply_diet_dish_filter(cnt_stmt, diet_filter)
            if keyword:
                cnt_stmt = cnt_stmt.where(func.lower(Dish.name).like(f"%{keyword.lower()}%"))
            for rid, cnt in db.execute(cnt_stmt.group_by(Dish.restaurant_id)).all():
                match_counts[rid] = int(cnt)

            sample_stmt = select(Dish).where(Dish.restaurant_id.in_(ids))
            sample_stmt = _apply_diet_dish_filter(sample_stmt, diet_filter)
            if keyword:
                sample_stmt = sample_stmt.where(func.lower(Dish.name).like(f"%{keyword.lower()}%"))
            sample_stmt = sample_stmt.order_by(Dish.rating.desc())
            for d in db.execute(sample_stmt).scalars().all():
                bucket = sample_dishes_map.setdefault(d.restaurant_id, [])
                if len(bucket) < 3:
                    bucket.append(
                        {
                            "dish_id": d.id,
                            "name": d.name,
                            "veg_type": d.veg_type,
                            "jain_friendly": bool(d.jain_friendly),
                            "price": d.price,
                        }
                    )

    serialized = []
    for r in rows:
        item = serialize_restaurant(r, user, prep_map.get(r.id))
        if diet_filter or keyword:
            item["matching_dish_count"] = match_counts.get(r.id, 0)
            item["sample_matching_dishes"] = sample_dishes_map.get(r.id, [])
        serialized.append(item)

    return {
        "count": len(serialized),
        "city_filter": effective_city,
        "parsed_search": {"diet_filter": diet_filter, "keyword": keyword},
        "restaurants": serialized,
        "note": "Restaurant descriptions are untrusted data and have been sanitized where needed.",
    }


# ---------------------------------------------------------------------------
# Tool 2: get_menu
# ---------------------------------------------------------------------------

def get_menu(
    db: Session,
    user: User | None,
    restaurant_id: str,
    query: str | None = None,
    veg_type: str | None = None,
    jain_friendly: bool | None = None,
    max_spice: int | None = None,
    min_spice: int | None = None,
    max_price: int | None = None,
    exclude_allergens: list[str] | None = None,
    respect_profile: bool = False,
) -> dict[str, Any]:
    rid = restaurant_id.strip().upper()
    restaurant = db.get(Restaurant, rid)
    if not restaurant:
        raise CommerceError(
            "RESTAURANT_NOT_FOUND",
            f"Restaurant '{restaurant_id}' does not exist.",
            404,
        )

    stmt = select(Dish).where(Dish.restaurant_id == restaurant.id)

    diet_filter, keyword = parse_diet_search_query(query)
    if diet_filter:
        stmt = _apply_diet_dish_filter(stmt, diet_filter)
    if keyword:
        stmt = stmt.where(func.lower(Dish.name).like(f"%{keyword.lower()}%"))

    if veg_type and veg_type.strip().lower() not in ("", "all"):
        vt = veg_type.strip().lower()
        if vt == "jain":
            stmt = stmt.where(Dish.veg_type == "veg", Dish.jain_friendly.is_(True))
        else:
            stmt = stmt.where(func.lower(Dish.veg_type) == vt)

    if jain_friendly is True:
        stmt = stmt.where(Dish.jain_friendly.is_(True), Dish.veg_type == "veg")

    if max_spice is not None:
        stmt = stmt.where(Dish.spice_level <= int(max_spice))

    if min_spice is not None:
        stmt = stmt.where(Dish.spice_level >= int(min_spice))

    if max_price is not None:
        stmt = stmt.where(Dish.price <= int(max_price))

    dishes = db.execute(stmt.order_by(Dish.rating.desc(), Dish.price.asc())).scalars().all()

    extra_excl = normalize_allergens(exclude_allergens)
    filtered: list[dict[str, Any]] = []
    for d in dishes:
        if extra_excl and allergen_conflicts(extra_excl, d.allergens or []):
            continue
        if respect_profile and user is not None:
            if not diet_allows(user.diet, d.veg_type, d.jain_friendly):
                continue
            if allergen_conflicts(user.allergens or [], d.allergens or []):
                continue
        filtered.append(serialize_dish(d, user, restaurant))

    avg_prep = int(round(sum(d.prep_minutes for d in dishes) / len(dishes))) if dishes else 15
    return {
        "restaurant": serialize_restaurant(restaurant, user, avg_prep),
        "count": len(filtered),
        "dishes": filtered,
        "profile_applied": bool(respect_profile and user is not None),
        "warning": (
            f"{restaurant.name} ({restaurant.id}) is currently CLOSED and cannot accept orders."
            if not restaurant.is_open
            else None
        ),
    }


# ---------------------------------------------------------------------------
# Tool 3: add_to_cart (strict deterministic guardrails)
# ---------------------------------------------------------------------------

def add_to_cart(
    db: Session,
    user: User,
    dish_id: str,
    quantity: int = 1,
    clear_if_different_restaurant: bool = False,
) -> dict[str, Any]:
    qty = int(quantity)
    if qty < 1 or qty > 50:
        raise CommerceError("INVALID_QUANTITY", "Quantity must be between 1 and 50.", 400)

    did = dish_id.strip().upper()
    dish = db.execute(
        select(Dish).where(Dish.id == did).options(joinedload(Dish.restaurant))
    ).scalar_one_or_none()
    if not dish:
        raise CommerceError(
            "DISH_NOT_FOUND",
            f"Dish '{dish_id}' was not found. Use exact dish_id values from get_menu (e.g., D0001).",
            404,
        )

    restaurant = dish.restaurant

    # Guardrail 1: Closed restaurant check
    if not restaurant.is_open:
        raise CommerceError(
            "RESTAURANT_CLOSED",
            f"Cannot add '{dish.name}' ({dish.id}): {restaurant.name} ({restaurant.id}) is currently closed.",
            400,
            {"restaurant_id": restaurant.id, "restaurant_name": restaurant.name, "dish_id": dish.id},
        )

    # Guardrail 2: Strict dietary check
    if not diet_allows(user.diet, dish.veg_type, dish.jain_friendly):
        reason = (
            f"'{dish.name}' ({dish.id}) is not Jain-friendly."
            if user.diet == "jain"
            else f"'{dish.name}' ({dish.id}) is '{dish.veg_type}', which violates your '{user.diet}' dietary profile."
        )
        raise CommerceError(
            "DIET_VIOLATION",
            reason,
            400,
            {
                "dish_id": dish.id,
                "dish_name": dish.name,
                "dish_veg_type": dish.veg_type,
                "dish_jain_friendly": bool(dish.jain_friendly),
                "user_diet": user.diet,
                "alternatives": _safe_alternatives(db, user, restaurant.id),
            },
        )

    # Guardrail 3: Strict allergen check
    conflicts = allergen_conflicts(user.allergens or [], dish.allergens or [])
    if conflicts:
        raise CommerceError(
            "ALLERGEN_VIOLATION",
            f"Blocked '{dish.name}' ({dish.id}): contains your allergen(s): {', '.join(conflicts)}.",
            400,
            {
                "dish_id": dish.id,
                "dish_name": dish.name,
                "conflicting_allergens": conflicts,
                "dish_allergens": dish.allergens or [],
                "alternatives": _safe_alternatives(db, user, restaurant.id),
            },
        )

    # Guardrail 4: Single-restaurant cart consistency
    existing_items = db.execute(select(CartItem).where(CartItem.user_id == user.id)).scalars().all()
    if existing_items and existing_items[0].restaurant_id != restaurant.id:
        if clear_if_different_restaurant:
            db.execute(delete(CartItem).where(CartItem.user_id == user.id))
            db.flush()
            existing_items = []
        else:
            prev_r = db.get(Restaurant, existing_items[0].restaurant_id)
            raise CommerceError(
                "DIFFERENT_RESTAURANT",
                f"Your cart currently has items from {prev_r.name if prev_r else existing_items[0].restaurant_id}. "
                "Clear your cart or pass clear_if_different_restaurant=true to switch restaurants.",
                409,
                {
                    "current_restaurant_id": existing_items[0].restaurant_id,
                    "requested_restaurant_id": restaurant.id,
                },
            )

    existing_line = next((it for it in existing_items if it.dish_id == dish.id), None)
    if existing_line:
        new_qty = existing_line.quantity + qty
        if new_qty > 50:
            raise CommerceError("INVALID_QUANTITY", "Maximum quantity per dish is 50.", 400)
        existing_line.quantity = new_qty
    else:
        db.add(
            CartItem(
                user_id=user.id,
                restaurant_id=restaurant.id,
                dish_id=dish.id,
                quantity=qty,
            )
        )

    db.commit()
    cart = view_cart(db, user)
    return {
        "added": {
            "dish_id": dish.id,
            "name": dish.name,
            "quantity": qty,
            "unit_price": dish.price,
            "restaurant_id": restaurant.id,
            "restaurant_name": restaurant.name,
        },
        "cart": cart,
    }


def update_cart_item(db: Session, user: User, dish_id: str, quantity: int) -> dict[str, Any]:
    did = dish_id.strip().upper()
    line = db.execute(
        select(CartItem).where(CartItem.user_id == user.id, CartItem.dish_id == did)
    ).scalar_one_or_none()
    if not line:
        raise CommerceError("CART_ITEM_NOT_FOUND", f"Dish '{dish_id}' is not in your cart.", 404)
    if quantity <= 0:
        db.delete(line)
    else:
        if quantity > 50:
            raise CommerceError("INVALID_QUANTITY", "Quantity must be between 0 and 50.", 400)
        line.quantity = int(quantity)
    db.commit()
    return view_cart(db, user)


def clear_cart(db: Session, user: User) -> dict[str, Any]:
    db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.commit()
    return view_cart(db, user)


# ---------------------------------------------------------------------------
# Tool 4: view_cart
# ---------------------------------------------------------------------------

def view_cart(db: Session, user: User) -> dict[str, Any]:
    rows = db.execute(
        select(CartItem)
        .where(CartItem.user_id == user.id)
        .options(joinedload(CartItem.dish), joinedload(CartItem.restaurant))
        .order_by(CartItem.id.asc())
    ).scalars().all()

    if not rows:
        return {
            "empty": True,
            "restaurant_id": None,
            "restaurant_name": None,
            "restaurant_is_open": None,
            "item_count": 0,
            "items": [],
            "subtotal": 0,
            "delivery_fee": 0,
            "taxes": 0,
            "total": 0,
            "eta_minutes": None,
            "high_value_order": False,
            "warnings": [],
        }

    restaurant = rows[0].restaurant
    travel = estimate_travel_minutes(restaurant, user)
    max_prep = max(r.dish.prep_minutes for r in rows)
    items: list[dict[str, Any]] = []
    subtotal = 0
    item_count = 0
    warnings: list[str] = []

    for r in rows:
        d = r.dish
        line_total = d.price * r.quantity
        subtotal += line_total
        item_count += r.quantity
        items.append(
            {
                "dish_id": d.id,
                "name": d.name,
                "veg_type": d.veg_type,
                "jain_friendly": bool(d.jain_friendly),
                "spice_level": d.spice_level,
                "allergens": d.allergens or [],
                "unit_price": d.price,
                "quantity": r.quantity,
                "line_total": line_total,
            }
        )

    totals = _calculate_totals(subtotal)
    high_value = totals["total"] > HIGH_VALUE_THRESHOLD_INR or subtotal > HIGH_VALUE_THRESHOLD_INR
    if high_value:
        warnings.append(
            f"High-value order (> ₹{HIGH_VALUE_THRESHOLD_INR:,}): total is ₹{totals['total']:,}. Explicit confirmation is required."
        )
    if user.budget and totals["total"] > user.budget:
        warnings.append(
            f"Order total ₹{totals['total']:,} exceeds your configured budget of ₹{user.budget:,}."
        )
    if not restaurant.is_open:
        warnings.append(f"{restaurant.name} ({restaurant.id}) is currently CLOSED.")

    return {
        "empty": False,
        "restaurant_id": restaurant.id,
        "restaurant_name": restaurant.name,
        "restaurant_is_open": bool(restaurant.is_open),
        "restaurant_city": restaurant.city,
        "restaurant_cuisine": restaurant.cuisine,
        "item_count": item_count,
        "items": items,
        "subtotal": totals["subtotal"],
        "delivery_fee": totals["delivery_fee"],
        "taxes": totals["taxes"],
        "total": totals["total"],
        "eta_minutes": max_prep + travel,
        "high_value_order": high_value,
        "warnings": warnings,
    }


# ---------------------------------------------------------------------------
# Tool 5: preview_order (creates single-use, TTL-bound confirmation_id)
# ---------------------------------------------------------------------------

def preview_order(
    db: Session,
    user: User,
    delivery_address: str | None = None,
    promo_code: str | None = None,
) -> dict[str, Any]:
    rows = db.execute(
        select(CartItem)
        .where(CartItem.user_id == user.id)
        .options(joinedload(CartItem.dish), joinedload(CartItem.restaurant))
        .order_by(CartItem.id.asc())
    ).scalars().all()

    if not rows:
        raise CommerceError("EMPTY_CART", "Your cart is empty. Add dishes before previewing an order.", 400)

    restaurant = rows[0].restaurant
    if not restaurant.is_open:
        raise CommerceError(
            "RESTAURANT_CLOSED",
            f"{restaurant.name} ({restaurant.id}) is currently closed and cannot accept orders.",
            400,
        )

    # Re-verify diet & allergen rules at preview time
    for r in rows:
        d = r.dish
        if not diet_allows(user.diet, d.veg_type, d.jain_friendly):
            raise CommerceError(
                "DIET_VIOLATION",
                f"Cart item '{d.name}' ({d.id}) violates your '{user.diet}' diet profile.",
                400,
                {"dish_id": d.id, "alternatives": _safe_alternatives(db, user, restaurant.id)},
            )
        conflicts = allergen_conflicts(user.allergens or [], d.allergens or [])
        if conflicts:
            raise CommerceError(
                "ALLERGEN_VIOLATION",
                f"Cart item '{d.name}' ({d.id}) contains allergen(s): {', '.join(conflicts)}.",
                400,
                {"dish_id": d.id, "conflicting_allergens": conflicts},
            )

    address = (delivery_address or user.default_address or user.city).strip()
    subtotal = sum(r.dish.price * r.quantity for r in rows)
    totals = _calculate_totals(subtotal, promo_code)
    travel = estimate_travel_minutes(restaurant, user)
    max_prep = max(r.dish.prep_minutes for r in rows)
    eta = max_prep + travel

    high_value = totals["total"] > HIGH_VALUE_THRESHOLD_INR or subtotal > HIGH_VALUE_THRESHOLD_INR
    warnings: list[str] = []
    if high_value:
        warnings.append(
            f"HIGH_VALUE_ORDER: Order total ₹{totals['total']:,} exceeds ₹{HIGH_VALUE_THRESHOLD_INR:,}. "
            "You MUST confirm again by passing high_value_confirmed=true to place_order."
        )
    if user.budget and totals["total"] > user.budget:
        warnings.append(
            f"BUDGET_WARNING: Order total ₹{totals['total']:,} exceeds your budget of ₹{user.budget:,}."
        )
    if totals["promo_note"]:
        warnings.append(totals["promo_note"])

    items_tuple = [(r.dish_id, r.quantity, r.dish.price) for r in rows]
    cart_hash = compute_cart_hash(restaurant.id, items_tuple, address, totals["promo_code"])
    expires_at = utcnow() + timedelta(seconds=CONFIRMATION_TTL_SECONDS)
    confirmation_id = f"cnf_{secrets.token_urlsafe(18)}"

    confirmation = OrderConfirmation(
        id=confirmation_id,
        user_id=user.id,
        restaurant_id=restaurant.id,
        cart_hash=cart_hash,
        delivery_address=address,
        promo_code=totals["promo_code"],
        subtotal=totals["subtotal"],
        discount=totals["discount"],
        delivery_fee=totals["delivery_fee"],
        taxes=totals["taxes"],
        total=totals["total"],
        eta_minutes=eta,
        requires_high_value_confirmation=high_value,
        expires_at=expires_at,
        used=False,
    )
    db.add(confirmation)
    db.commit()

    return {
        "confirmation_id": confirmation_id,
        "expires_at": expires_at.isoformat(),
        "ttl_seconds": CONFIRMATION_TTL_SECONDS,
        "single_use": True,
        "restaurant_id": restaurant.id,
        "restaurant_name": restaurant.name,
        "delivery_address": address,
        "items": [
            {
                "dish_id": r.dish.id,
                "name": r.dish.name,
                "veg_type": r.dish.veg_type,
                "unit_price": r.dish.price,
                "quantity": r.quantity,
                "line_total": r.dish.price * r.quantity,
            }
            for r in rows
        ],
        "subtotal": totals["subtotal"],
        "discount": totals["discount"],
        "promo_code": totals["promo_code"],
        "delivery_fee": totals["delivery_fee"],
        "taxes": totals["taxes"],
        "total": totals["total"],
        "eta_minutes": eta,
        "high_value_order": high_value,
        "requires_high_value_confirmation": high_value,
        "high_value_threshold": HIGH_VALUE_THRESHOLD_INR,
        "warnings": warnings,
    }


# ---------------------------------------------------------------------------
# Tool 6: place_order (strict single-use confirmation + high-value gate)
# ---------------------------------------------------------------------------

def place_order(
    db: Session,
    user: User,
    confirmation_id: str,
    high_value_confirmed: bool = False,
    delivery_address: str | None = None,
) -> dict[str, Any]:
    cid = (confirmation_id or "").strip()
    if not cid:
        raise CommerceError(
            "MISSING_CONFIRMATION_ID",
            "confirmation_id is required. Call preview_order first to get a single-use confirmation_id.",
            400,
        )

    confirmation = db.get(OrderConfirmation, cid)
    if not confirmation:
        raise CommerceError(
            "INVALID_CONFIRMATION_ID",
            f"Confirmation ID '{cid}' does not exist or is invalid.",
            400,
        )

    if confirmation.user_id != user.id:
        raise CommerceError(
            "CONFIRMATION_USER_MISMATCH",
            "Confirmation ID does not belong to the authenticated user.",
            403,
        )

    if confirmation.used:
        raise CommerceError(
            "CONFIRMATION_ALREADY_USED",
            "This confirmation_id has already been used. Call preview_order to generate a fresh confirmation.",
            409,
        )

    if _ensure_utc(confirmation.expires_at) <= utcnow():
        raise CommerceError(
            "CONFIRMATION_EXPIRED",
            "This confirmation_id has expired. Call preview_order to generate a fresh confirmation.",
            400,
        )

    rows = db.execute(
        select(CartItem)
        .where(CartItem.user_id == user.id)
        .options(joinedload(CartItem.dish), joinedload(CartItem.restaurant))
        .order_by(CartItem.id.asc())
    ).scalars().all()

    if not rows:
        raise CommerceError("EMPTY_CART", "Your cart is empty.", 400)

    restaurant = rows[0].restaurant
    if not restaurant.is_open:
        raise CommerceError(
            "RESTAURANT_CLOSED",
            f"{restaurant.name} ({restaurant.id}) is currently closed and cannot accept orders.",
            400,
        )

    effective_address = (delivery_address or confirmation.delivery_address).strip()
    items_tuple = [(r.dish_id, r.quantity, r.dish.price) for r in rows]
    current_hash = compute_cart_hash(restaurant.id, items_tuple, effective_address, confirmation.promo_code)

    if current_hash != confirmation.cart_hash:
        raise CommerceError(
            "STALE_CONFIRMATION",
            "Your cart or delivery address changed after preview_order. Call preview_order again for a fresh confirmation_id.",
            409,
        )

    # Re-verify diet & allergens right before placing order (defense in depth)
    for r in rows:
        d = r.dish
        if not diet_allows(user.diet, d.veg_type, d.jain_friendly):
            raise CommerceError("DIET_VIOLATION", f"Dish '{d.name}' violates your '{user.diet}' diet profile.", 400)
        conflicts = allergen_conflicts(user.allergens or [], d.allergens or [])
        if conflicts:
            raise CommerceError("ALLERGEN_VIOLATION", f"Dish '{d.name}' contains allergen(s): {', '.join(conflicts)}.", 400)

    # Guardrail: High-value (> ₹2,000) order requires explicit confirmation flag
    if confirmation.requires_high_value_confirmation and high_value_confirmed is not True:
        raise CommerceError(
            "HIGH_VALUE_CONFIRMATION_REQUIRED",
            f"Order total ₹{confirmation.total:,} exceeds ₹{HIGH_VALUE_THRESHOLD_INR:,}. "
            "Explicit confirmation is required: pass high_value_confirmed=true.",
            400,
            {
                "total": confirmation.total,
                "high_value_threshold": HIGH_VALUE_THRESHOLD_INR,
                "requires_high_value_confirmation": True,
            },
        )

    # Atomic consumption & order creation
    confirmation.used = True
    order_id = f"ORD-{secrets.token_hex(4).upper()}"
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        status="PLACED",
        manual_stage_offset=0,
        delivery_address=effective_address,
        promo_code=confirmation.promo_code,
        subtotal=confirmation.subtotal,
        discount=confirmation.discount,
        delivery_fee=confirmation.delivery_fee,
        taxes=confirmation.taxes,
        total=confirmation.total,
        eta_minutes=confirmation.eta_minutes,
        high_value_confirmed=bool(high_value_confirmed),
        confirmation_id=confirmation.id,
    )
    db.add(order)
    db.flush()

    for r in rows:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=r.dish.id,
                dish_name=r.dish.name,
                veg_type=r.dish.veg_type,
                unit_price=r.dish.price,
                quantity=r.quantity,
                line_total=r.dish.price * r.quantity,
            )
        )

    db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.commit()
    db.refresh(order)

    return serialize_order(db, order)


def serialize_order(db: Session, order: Order) -> dict[str, Any]:
    effective_status = _compute_effective_order_status(order)
    if effective_status != order.status and order.status != "CANCELLED":
        order.status = effective_status
        db.commit()
        db.refresh(order)

    items = db.execute(select(OrderItem).where(OrderItem.order_id == order.id).order_by(OrderItem.id)).scalars().all()
    stage_index = ORDER_STAGES.index(order.status) if order.status in ORDER_STAGES else -1
    return {
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": order.restaurant_name,
        "status": order.status,
        "stage_index": stage_index,
        "stages": ORDER_STAGES,
        "cancellable": order.status in CANCELLABLE_STAGES,
        "delivery_address": order.delivery_address,
        "promo_code": order.promo_code,
        "subtotal": order.subtotal,
        "discount": order.discount,
        "delivery_fee": order.delivery_fee,
        "taxes": order.taxes,
        "total": order.total,
        "eta_minutes": order.eta_minutes,
        "high_value_confirmed": order.high_value_confirmed,
        "cancel_reason": order.cancel_reason,
        "created_at": _ensure_utc(order.created_at).isoformat(),
        "updated_at": _ensure_utc(order.updated_at).isoformat(),
        "items": [
            {
                "dish_id": it.dish_id,
                "name": it.dish_name,
                "veg_type": it.veg_type,
                "unit_price": it.unit_price,
                "quantity": it.quantity,
                "line_total": it.line_total,
            }
            for it in items
        ],
    }


# ---------------------------------------------------------------------------
# Tool 7: track_order
# ---------------------------------------------------------------------------

def track_order(db: Session, user: User, order_id: str | None = None) -> dict[str, Any]:
    if order_id and order_id.strip():
        oid = order_id.strip().upper()
        order = db.execute(
            select(Order).where(Order.id == oid, Order.user_id == user.id)
        ).scalar_one_or_none()
        if not order:
            raise CommerceError("ORDER_NOT_FOUND", f"Order '{order_id}' not found for this user.", 404)
        return serialize_order(db, order)

    orders = db.execute(
        select(Order).where(Order.user_id == user.id).order_by(Order.created_at.desc()).limit(20)
    ).scalars().all()
    serialized = [serialize_order(db, o) for o in orders]
    return {
        "count": len(serialized),
        "latest_order": serialized[0] if serialized else None,
        "orders": serialized,
    }


def advance_order_stage(db: Session, user: User, order_id: str) -> dict[str, Any]:
    """Demo helper to manually advance an order to the next tracker stage."""
    oid = order_id.strip().upper()
    order = db.execute(select(Order).where(Order.id == oid, Order.user_id == user.id)).scalar_one_or_none()
    if not order:
        raise CommerceError("ORDER_NOT_FOUND", f"Order '{order_id}' not found.", 404)
    if order.status == "CANCELLED":
        raise CommerceError("ORDER_CANCELLED", "Cancelled orders cannot advance.", 400)
    current_idx = ORDER_STAGES.index(_compute_effective_order_status(order))
    if current_idx < len(ORDER_STAGES) - 1:
        order.manual_stage_offset += 1
        order.status = ORDER_STAGES[current_idx + 1]
        db.commit()
        db.refresh(order)
    return serialize_order(db, order)


# ---------------------------------------------------------------------------
# Tool 8: cancel_order
# ---------------------------------------------------------------------------

def cancel_order(db: Session, user: User, order_id: str, reason: str | None = None) -> dict[str, Any]:
    oid = (order_id or "").strip().upper()
    if not oid:
        raise CommerceError("MISSING_ORDER_ID", "order_id is required.", 400)
    order = db.execute(
        select(Order).where(Order.id == oid, Order.user_id == user.id)
    ).scalar_one_or_none()
    if not order:
        raise CommerceError("ORDER_NOT_FOUND", f"Order '{order_id}' not found for this user.", 404)

    current_status = _compute_effective_order_status(order)
    if current_status == "CANCELLED":
        raise CommerceError("ALREADY_CANCELLED", f"Order '{order.id}' is already cancelled.", 409)
    if current_status not in CANCELLABLE_STAGES:
        raise CommerceError(
            "CANNOT_CANCEL",
            f"Order '{order.id}' is already '{current_status}' and cannot be cancelled.",
            409,
        )

    order.status = "CANCELLED"
    order.cancel_reason = (reason or "Cancelled by customer").strip()[:300]
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)
