"""
FastAPI application — Subscription Manager API.

Run:
  uvicorn api.app.main:app --reload
"""

import json
import math
import re
from datetime import date, timedelta

from faker import Faker as _Faker
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from api.app.schemas import (
    ActionRequest,
    ActionResponse,
    AnalyticsResponse,
    ClientInfo,
    ClientListResponse,
    ManualSubscriptionRequest,
    OverrideRequest,
    Notification,
    NotificationsResponse,
    Recommendation,
    SubscriptionResponse,
    SubscriptionsListResponse,
    TopSubscription,
)
from api.db.models import ManualSubscription, SubscriptionCache, SubscriptionOverride, UserAction
from api.db.migrations import migrate
from api.db.session import get_db, get_engine
from ml.pipeline.analytics import (
    DAYS_PER_MONTH, _historical_median, compute_analytics, format_money,
)
from ml.pipeline.schema import Subscription as SubModel
from ml.pipeline.time_utils import get_simulation_today

app = FastAPI(title="Subscription Manager API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def migrate_database() -> None:
    migrate(get_engine(), get_simulation_today().date())


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    if request.url.path.endswith(("/subscriptions/manual", "/subscriptions/override")) and request.method in {"POST", "PUT"}:
        return JSONResponse(status_code=400, content={"detail": "Некорректные данные подписки."})
    from fastapi.exception_handlers import request_validation_exception_handler
    return await request_validation_exception_handler(request, exc)


# ── constants ─────────────────────────────────────────────────────────────────

_SCRIPTED_LABELS: dict[str, str] = {
    "scripted_01": "scripted_01 — рост цены",
    "scripted_02": "scripted_02 — пробный период",
    "scripted_03": "scripted_03 — заброшенный gaming",
    "scripted_04": "scripted_04 — много подписок",
    "scripted_05": "scripted_05 — новичок",
    "scripted_06": "scripted_06 — пересекающиеся даты",
    "scripted_07": "scripted_07 — бывший пользователь",
    "scripted_08": "scripted_08 — дублирующиеся сервисы",
    "scripted_09": "scripted_09 — ложный триггер",
    "scripted_10": "scripted_10 — семейный план",
}

_SCRIPTED_DISPLAY_NAMES: dict[str, str] = {
    "scripted_01": "Анна Петрова",
    "scripted_02": "Дмитрий Соколов",
    "scripted_03": "Максим Орлов",
    "scripted_04": "Екатерина Волкова",
    "scripted_05": "Артём Новиков",
    "scripted_06": "Ольга Кузнецова",
    "scripted_07": "Илья Морозов",
    "scripted_08": "Полина Лебедева",
    "scripted_09": "Кирилл Зайцев",
    "scripted_10": "София Соловьёва",
}

# One shared Faker instance; seed_instance() makes each call deterministic
_faker_ru = _Faker("ru_RU")

# Month names in dative case for delta text (index = month number 1–12)
_MONTH_DATIVE: list[str] = [
    "", "январю", "февралю", "марту", "апрелю", "маю", "июню",
    "июлю", "августу", "сентябрю", "октябрю", "ноябрю", "декабрю",
]

_VALID_ACTIONS = {
    "mark_important", "unmark_important",
    "mute_notifications", "unmute_notifications",
    "mark_false_positive",
    "hide", "unhide",
}

# undo action → list of forward actions to delete
_UNDO_MAP: dict[str, list[str]] = {
    "unmark_important":    ["mark_important"],
    "unmute_notifications": ["mute_notifications"],
    "unhide":              ["hide", "mark_false_positive"],
}

_TRIAL_SYMBOLIC_LIMIT_RUB = 10.0  # Matches the historical trial evidence rule.

_VALID_CATEGORIES = {
    "streaming_video", "streaming_music", "cloud_storage",
    "education", "gaming", "food_delivery", "productivity",
    "reading", "other",
}


# ── helpers ───────────────────────────────────────────────────────────────────

def _get_display_name(client_id: str) -> str:
    """Return a human-readable Russian name for a client."""
    if client_id in _SCRIPTED_DISPLAY_NAMES:
        return _SCRIPTED_DISPLAY_NAMES[client_id]
    # For client_NNNN: deterministic name via seed derived from the id string
    _faker_ru.seed_instance(hash(client_id) % 2**32)
    return _faker_ru.name()


def _compute_monthly_delta(
    visible_subs: list[SubModel],
    monthly_total: float,
    today: date,
) -> tuple[float | None, str | None]:
    """
    Compare current monthly_total against actual payments in the previous calendar month.

    current  = monthly_total (normalised, represents what is paid right now)
    previous = sum of price_history entries whose date falls in the prior month

    Returns (None, None) when there are no prior-month payments (new client / no history).
    Returns (None, None) when |delta| < 1 ₽ (no meaningful change).
    """
    prev_year  = today.year if today.month > 1 else today.year - 1
    prev_month = today.month - 1 if today.month > 1 else 12

    prev_total = 0.0
    for sub in visible_subs:
        for pay_date, pay_amount in sub.price_history:
            if pay_date.year == prev_year and pay_date.month == prev_month:
                prev_total += pay_amount

    if prev_total < 0.01:
        return None, None

    delta = monthly_total - prev_total
    if abs(delta) < 1.0:
        return None, None

    delta_rub = round(delta, 2)
    if delta > 0:
        return delta_rub, f"+{format_money(delta_rub)} ₽ за месяц"
    return delta_rub, f"{format_money(delta_rub)} ₽ за месяц"


def _include_client(client_id: str) -> bool:
    if client_id.startswith("scripted_"):
        try:
            return 1 <= int(client_id.split("_")[1]) <= 10
        except (ValueError, IndexError):
            return False
    return client_id.startswith("client_")


def _get_user_flags(db: Session, client_id: str) -> dict[str, set[str]]:
    """Return {merchant_name: set(active action_types)} for this client."""
    rows = db.query(UserAction).filter(UserAction.client_id == client_id).all()
    flags: dict[str, set[str]] = {}
    for row in rows:
        flags.setdefault(_identity(row.merchant_name), set()).add(row.action_type)
    return flags


def _derive_flags(action_types: set[str]) -> dict[str, bool]:
    return {
        "is_important":     "mark_important"       in action_types,
        "is_muted":         "mute_notifications"   in action_types,
        "is_hidden":        "hide"                 in action_types,
        "is_false_positive": "mark_false_positive" in action_types,
    }


def _historical_reasons(row: SubscriptionCache, history: list[dict]) -> list[str]:
    """Restore kopecks in known legacy reason templates from original evidence."""
    reasons = json.loads(row.reasons_json)
    amounts = [float(payment["amount"]) for payment in history]
    result = []
    for reason in reasons:
        if row.status == "price_increased" and len(amounts) >= 2:
            match = re.fullmatch(r"Цена выросла с .+? ₽ до .+? ₽ \(\+.+? ₽, \+.+?%\)", reason)
            if match:
                # Old price: classifier's median of early payments; new price: latest payment,
                # so reasons, notifications and the detail screen show the same numbers.
                old = _historical_median(amounts[:3] if len(amounts) >= 6 else amounts[:-1])
                new = amounts[-1]
                pct = round((new / old - 1) * 100) if old > 0 else 0
                reason = (f"Цена выросла с {format_money(old)} ₽ до {format_money(new)} ₽ "
                          f"(+{format_money(new - old)} ₽, +{pct}%)")
        elif row.status == "trial_ending" and amounts:
            if re.fullmatch(r"Обнаружен пробный период: последнее списание составило .+? ₽", reason):
                reason = f"Обнаружен пробный период: последнее списание составило {format_money(amounts[-1])} ₽"
            else:
                match = re.fullmatch(r"Первое полное списание (.+?) ₽ ожидается через .+? дн\.", reason)
                if match:
                    full = [amount for amount in amounts if amount >= _TRIAL_SYMBOLIC_LIMIT_RUB]
                    if row.n_payments < 3:
                        expected = row.amount
                    elif full:
                        expected = _historical_median(full)
                    else:
                        expected = None
                    amount_text = format_money(expected) if expected is not None else match.group(1)
                    reason = (f"Исторический прогноз: первое полное списание {amount_text} ₽ "
                              f"ожидалось {row.next_payment_date}.")
        result.append(reason)
    return result


def _cache_row_to_response(
    row: SubscriptionCache,
    flags: dict[str, bool],
    today: date,
) -> SubscriptionResponse:
    days_until = (date.fromisoformat(row.next_payment_date) - today).days
    history = json.loads(row.price_history_json)
    return SubscriptionResponse(
        client_id=row.client_id,
        merchant_name=row.merchant_name,
        category=row.category,
        amount=row.amount,
        monthly_amount=row.monthly_amount,
        price_history=history,
        period_days=row.period_days,
        first_payment_date=row.first_payment_date,
        last_payment_date=row.last_payment_date,
        next_payment_date=row.next_payment_date,
        days_until_next_payment=days_until,
        n_payments=row.n_payments,
        status=row.status,
        confidence=row.confidence,
        reasons=_historical_reasons(row, history),
        ml_probability=row.ml_probability,
        is_manual=False,
        **flags,
    )


def _manual_row_to_response(
    row: ManualSubscription,
    flags: dict[str, bool],
    today: date,
) -> SubscriptionResponse:
    base_date = date.fromisoformat(row.simulation_base_date)
    next_date = base_date + timedelta(days=row.period_days)
    monthly = round(row.amount * (DAYS_PER_MONTH / max(row.period_days, 1)), 2)
    today_str = base_date.isoformat()
    return SubscriptionResponse(
        client_id=row.client_id,
        merchant_name=row.merchant_name,
        category=row.category,
        amount=row.amount,
        monthly_amount=monthly,
        price_history=[{"date": today_str, "amount": row.amount}],
        period_days=row.period_days,
        first_payment_date=today_str,
        last_payment_date=today_str,
        next_payment_date=next_date.isoformat(),
        days_until_next_payment=(next_date - today).days,
        n_payments=1,
        status="active",
        confidence="high",
        reasons=["Добавлено вручную"],
        ml_probability=1.0,
        is_manual=True,
        **flags,
    )


def _identity(name: str) -> str:
    return name.strip().casefold()


def _effective_subscriptions(
    db: Session, client_id: str, today: date, *, include_overrides: bool = True,
) -> list[SubscriptionResponse]:
    flags = _get_user_flags(db, client_id)
    sources: dict[str, SubscriptionCache | ManualSubscription] = {}
    for row in db.query(SubscriptionCache).filter_by(client_id=client_id).order_by(SubscriptionCache.merchant_name):
        sources.setdefault(_identity(row.merchant_name), row)
    for row in db.query(ManualSubscription).filter_by(client_id=client_id).order_by(ManualSubscription.merchant_name):
        sources[_identity(row.merchant_name)] = row
    overrides = {row.merchant_key: row for row in db.query(SubscriptionOverride).filter_by(client_id=client_id)}
    result = []
    for key, row in sources.items():
        action_flags = _derive_flags(flags.get(key, set()))
        sub = (_manual_row_to_response(row, action_flags, today) if isinstance(row, ManualSubscription)
               else _cache_row_to_response(row, action_flags, today))
        override = overrides.get(key) if include_overrides else None
        if override is not None:
            sub.amount = override.amount
            sub.period_days = override.period_days
            sub.category = override.category
            sub.next_payment_date = override.next_payment_date
            sub.days_until_next_payment = (date.fromisoformat(override.next_payment_date) - today).days
            sub.monthly_amount = round(override.amount * (DAYS_PER_MONTH / override.period_days), 2)
            sub.is_edited = True
        result.append(sub)
    return sorted(result, key=lambda sub: sub.next_payment_date)


def _validate_projected_amounts(
    effective: list[SubscriptionResponse],
    base: list[SubscriptionResponse],
    candidate: SubscriptionResponse | None = None,
) -> None:
    """Keep every possible visible total finite, including after unhide or reset."""
    current = {_identity(sub.merchant_name): sub for sub in effective}
    originals = {_identity(sub.merchant_name): sub for sub in base}
    if candidate is not None:
        key = _identity(candidate.merchant_name)
        current[key] = candidate
        if key not in originals:
            originals[key] = candidate

    monthly_total = 0.0
    historical_totals: dict[str, float] = {}
    for identity, sub in current.items():
        original = originals[identity]
        monthly = sub.amount * (DAYS_PER_MONTH / sub.period_days)
        base_monthly = original.amount * (DAYS_PER_MONTH / original.period_days)
        monthly_total += max(monthly, base_monthly)
        if not all(math.isfinite(value) for value in (monthly, base_monthly, monthly_total)):
            raise HTTPException(status_code=400, detail="Сумма слишком велика для расчёта итогов подписок.")
        # Historical dates and amounts remain those of the original source.
        for payment in original.price_history:
            month = payment.date[:7]
            total = historical_totals.get(month, 0.0) + payment.amount
            if not math.isfinite(total):
                raise HTTPException(status_code=400, detail="Сумма слишком велика для расчёта истории платежей.")
            historical_totals[month] = total


def _as_submodel(sub: SubscriptionResponse) -> SubModel:
    return SubModel(
        client_id=sub.client_id, merchant_name=sub.merchant_name, category=sub.category,
        amount=sub.amount, price_history=[(date.fromisoformat(p.date), p.amount) for p in sub.price_history],
        period_days=sub.period_days, first_payment_date=date.fromisoformat(sub.first_payment_date),
        last_payment_date=date.fromisoformat(sub.last_payment_date),
        next_payment_date=date.fromisoformat(sub.next_payment_date), n_payments=sub.n_payments,
        status=sub.status, confidence=sub.confidence, reasons=sub.reasons, ml_probability=sub.ml_probability,
    )


def _find_subscription(db: Session, client_id: str, name: str, today: date) -> SubscriptionResponse:
    _require_client(client_id, db)
    for sub in _effective_subscriptions(db, client_id, today):
        if _identity(sub.merchant_name) == _identity(name):
            return sub
    raise HTTPException(status_code=404, detail="subscription not found")


def _require_client(client_id: str, db: Session) -> None:
    has_cache = db.query(SubscriptionCache.client_id).filter(
        SubscriptionCache.client_id == client_id
    ).first()
    has_manual = db.query(ManualSubscription.client_id).filter(
        ManualSubscription.client_id == client_id
    ).first()
    if not has_cache and not has_manual:
        raise HTTPException(status_code=404, detail="client not found")


# ── endpoints ─────────────────────────────────────────────────────────────────

@app.get("/api/v1/clients", response_model=ClientListResponse)
def get_clients(db: Session = Depends(get_db)):
    cache_ids: set[str] = {
        r[0] for r in db.query(SubscriptionCache.client_id).distinct()
    }
    manual_ids: set[str] = {
        r[0] for r in db.query(ManualSubscription.client_id).distinct()
    }
    all_ids = cache_ids | manual_ids

    scripted = sorted(
        [c for c in all_ids if _include_client(c) and c.startswith("scripted_")],
        key=lambda x: int(x.split("_")[1]),
    )
    random_clients = sorted(c for c in all_ids if c.startswith("client_"))

    clients = [
        ClientInfo(
            id=cid,
            label=_SCRIPTED_LABELS.get(cid, cid),
            display_name=_get_display_name(cid),
        )
        for cid in scripted + random_clients
    ]
    today = get_simulation_today().date()
    return ClientListResponse(simulation_today=today.isoformat(), clients=clients)


@app.get("/api/v1/clients/{client_id}/subscriptions", response_model=SubscriptionsListResponse)
def get_subscriptions(
    client_id: str,
    include_hidden: bool = False,
    db: Session = Depends(get_db),
):
    _require_client(client_id, db)
    today = get_simulation_today().date()
    subs = _effective_subscriptions(db, client_id, today)
    if not include_hidden:
        subs = [s for s in subs if not s.is_hidden and not s.is_false_positive]
    return SubscriptionsListResponse(client_id=client_id, subscriptions=subs)


@app.get("/api/v1/clients/{client_id}/analytics", response_model=AnalyticsResponse)
def get_analytics(client_id: str, db: Session = Depends(get_db)):
    _require_client(client_id, db)
    today = get_simulation_today().date()
    effective = _effective_subscriptions(db, client_id, today)
    visible = [_as_submodel(s) for s in effective if not s.is_hidden and not s.is_false_positive]
    analytics = compute_analytics(client_id, visible)
    delta_rub, delta_text = _compute_monthly_delta(visible, analytics.monthly_total, today)

    return AnalyticsResponse(
        client_id=client_id,
        monthly_total=round(analytics.monthly_total, 2),
        monthly_delta_rub=delta_rub,
        monthly_delta_text=delta_text,
        potential_savings=round(analytics.potential_savings, 2),
        top_3=[
            TopSubscription(
                merchant_name=s.merchant_name,
                category=s.category,
                amount=s.amount,
                monthly_amount=round(s.amount * (DAYS_PER_MONTH / max(s.period_days, 1)), 2),
                status=s.status,
            )
            for s in analytics.top_3
        ],
        recommendations=[
            Recommendation(
                merchant_name=r.merchant_name,
                text=r.text,
                reasons=r.reasons,
                monthly_amount=round(r.monthly_amount, 2),
            )
            for r in analytics.recommendations
        ],
    )


@app.get("/api/v1/clients/{client_id}/notifications", response_model=NotificationsResponse)
def get_notifications(client_id: str, db: Session = Depends(get_db)):
    _require_client(client_id, db)
    today = get_simulation_today().date()
    effective = [s for s in _effective_subscriptions(db, client_id, today)
                 if not s.is_hidden and not s.is_false_positive]
    muted = {s.merchant_name for s in effective if s.is_muted}
    visible = [_as_submodel(s) for s in effective]

    analytics = compute_analytics(client_id, visible)

    notifications = [
        Notification(
            date=n.date.isoformat(),
            text=n.text,
            type=n.type,
            merchant_name=n.merchant_name,
        )
        for n in analytics.notifications
        # summary (merchant_name=None) is always included; others only if not muted
        if n.merchant_name is None or n.merchant_name not in muted
    ]
    return NotificationsResponse(client_id=client_id, notifications=notifications)


@app.post("/api/v1/clients/{client_id}/actions", response_model=ActionResponse)
def post_action(
    client_id: str,
    req: ActionRequest,
    db: Session = Depends(get_db),
):
    if req.action_type not in _VALID_ACTIONS:
        raise HTTPException(status_code=400, detail=f"unknown action_type: {req.action_type}")

    key = _identity(req.merchant_name)
    sources = _effective_subscriptions(db, client_id, get_simulation_today().date())
    match = next((sub for sub in sources if _identity(sub.merchant_name) == key), None)
    if match is None:
        raise HTTPException(status_code=400, detail="merchant not found for this client")
    actions = db.query(UserAction).filter_by(client_id=client_id).all()
    if req.action_type in _UNDO_MAP:
        for action in actions:
            if _identity(action.merchant_name) == key and action.action_type in _UNDO_MAP[req.action_type]:
                db.delete(action)
    elif not any(_identity(a.merchant_name) == key and a.action_type == req.action_type for a in actions):
        db.add(UserAction(client_id=client_id, merchant_name=match.merchant_name, action_type=req.action_type))

    db.commit()
    return ActionResponse(ok=True)


@app.post(
    "/api/v1/clients/{client_id}/subscriptions/manual",
    response_model=SubscriptionResponse,
    status_code=201,
)
def add_manual_subscription(
    client_id: str,
    req: ManualSubscriptionRequest,
    db: Session = Depends(get_db),
):
    # BEGIN IMMEDIATE serializes the identity check and insert across SQLite writers.
    db.execute(text("BEGIN IMMEDIATE"))
    today = get_simulation_today().date()
    key = _identity(req.merchant_name)
    effective = _effective_subscriptions(db, client_id, today)
    if any(_identity(s.merchant_name) == key for s in effective):
        db.rollback()
        return JSONResponse(status_code=409, content={
            "detail": "Подписка с таким названием уже существует. Измените существующую подписку.",
            "code": "subscription_exists",
        })
    row = ManualSubscription(client_id=client_id, merchant_name=req.merchant_name,
                             amount=req.amount, period_days=req.period_days, category=req.category,
                             simulation_base_date=today.isoformat())
    candidate = _manual_row_to_response(row, _derive_flags(set()), today)
    _validate_projected_amounts(
        effective, _effective_subscriptions(db, client_id, today, include_overrides=False), candidate,
    )
    db.add(row)
    db.commit()
    return _find_subscription(db, client_id, req.merchant_name, today)


@app.put("/api/v1/clients/{client_id}/subscriptions/override", response_model=SubscriptionResponse)
def put_override(client_id: str, req: OverrideRequest, db: Session = Depends(get_db)):
    today = get_simulation_today().date()
    db.execute(text("BEGIN IMMEDIATE"))
    existing = _find_subscription(db, client_id, req.merchant_name, today)
    candidate = existing.model_copy(update={
        "amount": req.amount, "period_days": req.period_days, "category": req.category,
        "next_payment_date": req.next_payment_date,
    })
    _validate_projected_amounts(
        _effective_subscriptions(db, client_id, today),
        _effective_subscriptions(db, client_id, today, include_overrides=False), candidate,
    )
    key = _identity(req.merchant_name)
    row = db.get(SubscriptionOverride, (client_id, key))
    if row is None:
        row = SubscriptionOverride(client_id=client_id, merchant_key=key)
        db.add(row)
    row.amount = req.amount
    row.period_days = req.period_days
    row.next_payment_date = req.next_payment_date
    row.category = req.category
    db.commit()
    return _find_subscription(db, client_id, req.merchant_name, today)


@app.delete("/api/v1/clients/{client_id}/subscriptions/override", response_model=SubscriptionResponse)
def delete_override(client_id: str, merchant_name: str, db: Session = Depends(get_db)):
    today = get_simulation_today().date()
    db.execute(text("BEGIN IMMEDIATE"))
    _find_subscription(db, client_id, merchant_name, today)
    row = db.get(SubscriptionOverride, (client_id, _identity(merchant_name)))
    if row is not None:
        db.delete(row)
    db.commit()
    return _find_subscription(db, client_id, merchant_name, today)
