"""Pydantic schemas for Twiggy Genie REST API."""

from __future__ import annotations

from pydantic import BaseModel, Field


class EvalTokenRequest(BaseModel):
    diet: str = Field(default="veg", description="veg | jain | eggetarian | nonveg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: int | None = Field(default=None, ge=0)
    address: str | None = None
    lat: float | None = None
    lng: float | None = None
    display_name: str | None = None


class ProfileUpdateRequest(BaseModel):
    diet: str | None = None
    allergens: list[str] | None = None
    city: str | None = None
    budget: int | None = Field(default=None, ge=0)
    default_address: str | None = None
    display_name: str | None = None


class AddToCartRequest(BaseModel):
    dish_id: str = Field(..., min_length=1)
    quantity: int = Field(default=1, ge=1, le=50)
    clear_if_different_restaurant: bool = False


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class PreviewOrderRequest(BaseModel):
    delivery_address: str | None = None
    promo_code: str | None = None


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=1)
    high_value_confirmed: bool = False
    delivery_address: str | None = None


class CancelOrderRequest(BaseModel):
    reason: str | None = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatStreamRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    history: list[ChatMessage] = Field(default_factory=list)
    city: str | None = None
