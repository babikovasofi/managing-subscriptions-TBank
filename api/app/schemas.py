from datetime import date
import math
import re

from pydantic import BaseModel, field_validator


class PriceHistoryItem(BaseModel):
    date: str
    amount: float


class SubscriptionResponse(BaseModel):
    client_id: str
    merchant_name: str
    category: str
    amount: float
    monthly_amount: float
    price_history: list[PriceHistoryItem]
    period_days: int
    first_payment_date: str
    last_payment_date: str
    next_payment_date: str
    days_until_next_payment: int
    n_payments: int
    status: str
    confidence: str
    reasons: list[str]
    ml_probability: float
    is_important: bool
    is_muted: bool
    is_hidden: bool
    is_false_positive: bool
    is_manual: bool
    is_edited: bool = False


class TopSubscription(BaseModel):
    merchant_name: str
    category: str
    amount: float
    monthly_amount: float
    status: str


class Notification(BaseModel):
    date: str
    text: str
    type: str
    merchant_name: str | None = None


class Recommendation(BaseModel):
    merchant_name: str
    text: str
    reasons: list[str]
    monthly_amount: float


class ClientInfo(BaseModel):
    id: str
    label: str
    display_name: str


class ClientListResponse(BaseModel):
    simulation_today: str
    clients: list[ClientInfo]


class SubscriptionsListResponse(BaseModel):
    client_id: str
    subscriptions: list[SubscriptionResponse]


class AnalyticsResponse(BaseModel):
    client_id: str
    monthly_total: float
    monthly_delta_rub: float | None = None
    monthly_delta_text: str | None = None
    potential_savings: float
    top_3: list[TopSubscription]
    recommendations: list[Recommendation]


class NotificationsResponse(BaseModel):
    client_id: str
    notifications: list[Notification]


class ActionRequest(BaseModel):
    action_type: str
    merchant_name: str


class ActionResponse(BaseModel):
    ok: bool


CATEGORIES = {"streaming_video", "streaming_music", "cloud_storage", "education", "gaming", "food_delivery", "productivity", "reading", "other"}


class ManualSubscriptionRequest(BaseModel):
    merchant_name: str
    amount: float
    period_days: int
    category: str

    @field_validator("merchant_name", mode="before")
    @classmethod
    def validate_name(cls, value: object) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("merchant_name cannot be empty")
        return value

    @field_validator("amount", mode="before")
    @classmethod
    def validate_amount(cls, value: object) -> float:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("amount must be finite and > 0")
        try:
            amount = float(value)
        except OverflowError as exc:
            raise ValueError("amount must be finite and > 0") from exc
        if not math.isfinite(amount) or amount <= 0:
            raise ValueError("amount must be finite and > 0")
        return amount

    @field_validator("period_days", mode="before")
    @classmethod
    def validate_period(cls, value: object) -> int:
        if type(value) is not int or not 1 <= value <= 366:
            raise ValueError("period_days must be an integer from 1 to 366")
        return value

    @field_validator("category", mode="before")
    @classmethod
    def validate_category(cls, value: object) -> str:
        if not isinstance(value, str) or value not in CATEGORIES:
            raise ValueError("invalid category")
        return value


class OverrideRequest(ManualSubscriptionRequest):
    next_payment_date: str

    @field_validator("next_payment_date", mode="before")
    @classmethod
    def validate_date(cls, value: object) -> str:
        if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            raise ValueError("invalid date")
        date.fromisoformat(value)
        return value
