"""Centralized configuration for Twiggy Genie backend."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR

RESTAURANTS_JSON = DATA_DIR / "restaurants.json"
DISHES_JSON = DATA_DIR / "dishes.json"
INTENTS_JSON = DATA_DIR / "intents.json"

DB_PATH = Path(os.environ.get("TWIGGY_DB_PATH", str(BACKEND_DIR / "twiggy.db")))
DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{DB_PATH}")

CONFIRMATION_TTL_SECONDS = int(os.environ.get("CONFIRMATION_TTL_SECONDS", "300"))
HIGH_VALUE_THRESHOLD_INR = int(os.environ.get("HIGH_VALUE_THRESHOLD_INR", "2000"))
DELIVERY_FEE_INR = int(os.environ.get("DELIVERY_FEE_INR", "35"))
FREE_DELIVERY_MIN_INR = int(os.environ.get("FREE_DELIVERY_MIN_INR", "499"))
TAX_RATE = float(os.environ.get("TAX_RATE", "0.05"))  # 5% GST on food

PROMO_CODES = {
    "GENIE50": {"type": "flat", "value": 50, "min_subtotal": 199, "label": "₹50 off above ₹199"},
    "WELCOME10": {"type": "percent", "value": 10, "max_discount": 100, "min_subtotal": 150, "label": "10% off up to ₹100"},
    "FEAST100": {"type": "flat", "value": 100, "min_subtotal": 599, "label": "₹100 off above ₹599"},
}

CITY_DEFAULT_COORDS: dict[str, tuple[float, float, str]] = {
    "Bengaluru": (12.9716, 77.5946, "Indiranagar, Bengaluru"),
    "Mumbai": (19.0760, 72.8777, "Bandra West, Mumbai"),
    "Delhi": (28.6139, 77.2090, "Connaught Place, New Delhi"),
    "Hyderabad": (17.3850, 78.4867, "Jubilee Hills, Hyderabad"),
    "Chennai": (13.0827, 80.2707, "T. Nagar, Chennai"),
    "Pune": (18.5204, 73.8567, "Koregaon Park, Pune"),
}

VALID_DIETS = {"veg", "jain", "eggetarian", "nonveg"}
DIET_ALIASES = {
    "veg": "veg",
    "vegetarian": "veg",
    "jain": "jain",
    "egg": "eggetarian",
    "eggetarian": "eggetarian",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "non vegetarian": "nonveg",
}

ALLERGEN_ALIASES = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "tree_nut": "tree_nut",
    "tree nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree nuts": "tree_nut",
    "nuts": "tree_nut",
    "almond": "tree_nut",
    "cashew": "tree_nut",
    "egg": "egg",
    "eggs": "egg",
}

ORDER_STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
CANCELLABLE_STAGES = {"PLACED", "ACCEPTED", "PREPARING"}
