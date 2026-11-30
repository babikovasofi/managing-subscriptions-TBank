"""
Initialize the SQLite database with ML pipeline results.

Run once before starting the API:
  python -m api.init_db
"""

import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from sqlalchemy import Engine, text
from sqlalchemy.orm import sessionmaker

from api.db.models import ManualSubscription, SubscriptionCache
from api.db.migrations import migrate
from ml.pipeline.time_utils import get_simulation_today
from api.db.session import get_engine
from data.generator.config import TRANSACTIONS_OUTPUT_PATH
from ml.pipeline.analytics import DAYS_PER_MONTH


def run_pipeline(path: str):
    from ml.pipeline.run import run_pipeline as run
    return run(path)


def main(engine: Engine | None = None, tx_path: Path | None = None) -> None:
    engine = engine or get_engine()
    db_path = Path(engine.url.database) if engine.url.database else Path(":memory:")
    original_mtime = db_path.stat().st_mtime if db_path.exists() else None
    migrate(engine, get_simulation_today().date())
    print("Tables created (or already exist).")

    # Skip rebuild if the DB is newer than transactions.csv and already has data.
    tx_path = tx_path or Path(TRANSACTIONS_OUTPUT_PATH)
    if db_path.exists() and tx_path.exists():
        _Session = sessionmaker(bind=engine)
        with _Session() as _s:
            cached_count = _s.query(SubscriptionCache).count()
        if cached_count > 0 and original_mtime is not None and original_mtime > tx_path.stat().st_mtime:
            print(f"DB is fresh ({cached_count} cached rows, newer than transactions.csv). Skipping rebuild.")
            return

    print("Running ML pipeline on full dataset...")
    results = run_pipeline(str(tx_path))
    total_subs = sum(len(subs) for subs in results.values())
    print(f"Pipeline done: {len(results)} clients, {total_subs} subscriptions total.")

    Session = sessionmaker(bind=engine)
    with Session() as session:
        # Serialize cache replacement with manual creation and override writes.
        session.execute(text("BEGIN IMMEDIATE"))
        deleted = session.query(SubscriptionCache).delete()
        print(f"Cleared {deleted} old cache rows.")

        rows_added = 0
        for client_id, subs in results.items():
            for sub in subs:
                monthly = round(sub.amount * (DAYS_PER_MONTH / max(sub.period_days, 1)), 2)
                price_history_json = json.dumps([
                    {"date": d.isoformat(), "amount": float(a)}
                    for d, a in sub.price_history
                ])
                session.add(SubscriptionCache(
                    client_id=sub.client_id,
                    merchant_name=sub.merchant_name,
                    category=sub.category,
                    amount=sub.amount,
                    monthly_amount=monthly,
                    price_history_json=price_history_json,
                    period_days=sub.period_days,
                    first_payment_date=sub.first_payment_date.isoformat(),
                    last_payment_date=sub.last_payment_date.isoformat(),
                    next_payment_date=sub.next_payment_date.isoformat(),
                    n_payments=sub.n_payments,
                    status=sub.status,
                    confidence=sub.confidence,
                    reasons_json=json.dumps(sub.reasons, ensure_ascii=False),
                    ml_probability=sub.ml_probability,
                ))
                rows_added += 1

        session.flush()
        # Use the same identity, visibility and reset projection as API writes.
        from fastapi import HTTPException
        from api.app.main import _effective_subscriptions, _validate_projected_amounts

        client_ids = {row[0] for row in session.query(SubscriptionCache.client_id).distinct()}
        client_ids.update(row[0] for row in session.query(ManualSubscription.client_id).distinct())
        today = get_simulation_today().date()
        for client_id in client_ids:
            try:
                effective = _effective_subscriptions(session, client_id, today)
                base = _effective_subscriptions(session, client_id, today, include_overrides=False)
                _validate_projected_amounts(effective, base)
            except HTTPException as exc:
                raise ValueError(f"Cache rebuild rejected for client {client_id}: {exc.detail}") from exc
        session.commit()

    print(f"Wrote {rows_added} rows to subscriptions_cache.")
    print(f"DB path: {engine.url}")


if __name__ == "__main__":
    main()
