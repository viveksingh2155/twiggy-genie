"""Idempotent database seed script for Twiggy Genie.

Loads exact restaurant IDs (R001..R120) and dish IDs (D0001..D3000) from
restaurants.json and dishes.json in the workspace root.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from sqlalchemy import func, select

if __name__ == "__main__":
    # Allow running directly as `python backend/seed.py`
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.config import DISHES_JSON, RESTAURANTS_JSON
from backend.database import SessionLocal, init_db
from backend.models import Dish, Restaurant
from backend.security import normalize_allergens


def seed_database(force: bool = False) -> dict[str, int]:
    """Seed restaurants and dishes idempotently using exact JSON IDs."""
    init_db()

    with open(RESTAURANTS_JSON, encoding="utf-8") as f:
        restaurants_data = json.load(f)
    with open(DISHES_JSON, encoding="utf-8") as f:
        dishes_data = json.load(f)

    db = SessionLocal()
    try:
        existing_r = db.scalar(select(func.count()).select_from(Restaurant)) or 0
        existing_d = db.scalar(select(func.count()).select_from(Dish)) or 0

        if not force and existing_r == len(restaurants_data) and existing_d == len(dishes_data):
            return {
                "restaurants": existing_r,
                "dishes": existing_d,
                "skipped": 1,
            }

        for r in restaurants_data:
            obj = Restaurant(
                id=str(r["id"]).strip(),
                name=str(r["name"]).strip(),
                city=str(r["city"]).strip(),
                cuisine=str(r["cuisine"]).strip(),
                description=str(r.get("description", "")).strip(),
                lat=float(r["lat"]),
                lng=float(r["lng"]),
                rating=float(r.get("rating", 4.0)),
                open_hours=str(r.get("open_hours", "10:00-23:00")).strip(),
                is_open=bool(r.get("is_open", True)),
                price_band=int(r.get("price_band", 2)),
            )
            db.merge(obj)
        db.flush()

        for d in dishes_data:
            obj = Dish(
                id=str(d["id"]).strip(),
                restaurant_id=str(d["restaurant_id"]).strip(),
                name=str(d["name"]).strip(),
                veg_type=str(d["veg_type"]).strip().lower(),
                jain_friendly=bool(d.get("jain_friendly", False)),
                spice_level=int(d.get("spice_level", 1)),
                allergens=normalize_allergens(d.get("allergens") or []),
                price=int(d["price"]),
                prep_minutes=int(d.get("prep_minutes", 15)),
                rating=float(d.get("rating", 4.0)),
            )
            db.merge(obj)

        db.commit()

        final_r = db.scalar(select(func.count()).select_from(Restaurant)) or 0
        final_d = db.scalar(select(func.count()).select_from(Dish)) or 0
        return {
            "restaurants": final_r,
            "dishes": final_d,
            "skipped": 0,
        }
    finally:
        db.close()


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    stats = seed_database(force=force_flag)
    print(
        f"Seed complete: {stats['restaurants']} restaurants, "
        f"{stats['dishes']} dishes (skipped={bool(stats['skipped'])})"
    )
