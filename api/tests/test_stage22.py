import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

import api.app.main as main
import api.init_db as init_db
import ml.pipeline.analytics as analytics
from api.db.migrations import migrate
from api.db.models import ManualSubscription, SubscriptionCache, SubscriptionOverride, UserAction
from api.db.session import get_db
from ml.pipeline.schema import Subscription

TODAY = datetime(2026, 5, 22)
BASE = "/api/v1/clients/c"


def cache(name="Service", amount=200, status="price_increased", category="gaming"):
    return SubscriptionCache(client_id="c", merchant_name=name, category=category, amount=amount,
        monthly_amount=round(amount*30.44/30, 2), price_history_json=json.dumps([
            {"date": "2026-04-01", "amount": 100}, {"date": "2026-05-01", "amount": 200}]),
        period_days=30, first_payment_date="2026-04-01", last_payment_date="2026-05-01",
        next_payment_date="2026-05-23", n_payments=2, status=status, confidence="high",
        reasons_json='["evidence"]', ml_probability=.9)


@pytest.fixture
def env(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'db.sqlite'}", connect_args={"check_same_thread": False})
    migrate(engine, TODAY.date())
    sessions = sessionmaker(bind=engine)
    with sessions.begin() as db:
        db.add(cache())
    def get_test_db():
        with sessions() as db:
            yield db
    monkeypatch.setattr(main, "get_simulation_today", lambda: TODAY)
    monkeypatch.setattr(analytics, "get_simulation_today", lambda: TODAY)
    monkeypatch.setattr(init_db, "get_simulation_today", lambda: TODAY)
    main.app.dependency_overrides[get_db] = get_test_db
    client = TestClient(main.app)
    yield client, sessions, engine, tmp_path
    client.close()
    main.app.dependency_overrides.clear()
    engine.dispose()


def edit(client, **kw):
    payload = dict(merchant_name="Service", amount=450, period_days=30, category="other", next_payment_date="2026-05-24")
    payload.update(kw)
    return client.put(BASE + "/subscriptions/override", json=payload)


def listing(client, hidden=False):
    return client.get(BASE + "/subscriptions", params={"include_hidden": hidden}).json()["subscriptions"]


def test_override_history_analytics_and_reset(env):
    client, sessions, _, _ = env
    original = listing(client)[0]
    for _ in range(2):
        result = edit(client)
        assert result.status_code == 200
        assert result.json()["is_edited"]
    changed = listing(client)[0]
    assert changed["amount"] == 450 and changed["next_payment_date"] == "2026-05-24"
    for field in ("price_history", "first_payment_date", "last_payment_date", "n_payments", "ml_probability", "status", "reasons"):
        assert changed[field] == original[field]
    totals = client.get(BASE + "/analytics").json()
    assert totals["monthly_total"] == 456.6 and totals["top_3"][0]["amount"] == 450
    alerts = client.get(BASE + "/notifications").json()["notifications"]
    assert any("450" in n["text"] for n in alerts if n["type"] == "upcoming_payment")
    assert any("100" in n["text"] and "200" in n["text"] and "450" not in n["text"] for n in alerts if n["type"] == "price_increased")
    with sessions() as db:
        assert db.query(SubscriptionOverride).count() == 1
    for _ in range(2):
        response = client.delete(BASE + "/subscriptions/override", params={"merchant_name": " SERVICE "})
        assert response.status_code == 200 and response.json() == original


@pytest.mark.parametrize("fields", [dict(amount=0), dict(amount=-1), dict(amount="2"), dict(amount=float('nan')), dict(amount=float('inf')), dict(amount=True), dict(period_days=0), dict(period_days=367), dict(period_days=1.5), dict(period_days=True), dict(category="bad"), dict(next_payment_date="2026-02-30"), dict(next_payment_date="2026-5-01")])
def test_validation(env, fields):
    client, _, _, _ = env
    original = listing(client)[0]
    # httpx correctly refuses non-standard JSON; send these payloads explicitly.
    if isinstance(fields.get("amount"), float) and not __import__('math').isfinite(fields['amount']):
        body = '{"merchant_name":"Service","amount":' + str(fields['amount']).replace('nan','NaN').replace('inf','Infinity') + ',"period_days":30,"category":"other","next_payment_date":"2026-05-24"}'
        response = client.put(BASE + "/subscriptions/override", content=body, headers={"content-type": "application/json"})
    else:
        response = edit(client, **fields)
    assert response.status_code == 400
    assert listing(client)[0] == original


def test_missing_malformed_unknown(env):
    client, _, _, _ = env
    for path, method in [("/subscriptions/manual", client.post), ("/subscriptions/override", client.put)]:
        assert method(BASE + path, json={}).status_code == 400
        assert method(BASE + path, content="{", headers={"content-type":"application/json"}).status_code == 400
    assert edit(client, merchant_name="unknown").status_code == 404
    assert client.delete(BASE + "/subscriptions/override", params={"merchant_name":"unknown"}).status_code == 404
    assert client.put("/api/v1/clients/unknown/subscriptions/override", json=dict(merchant_name="x", amount=1, period_days=1, category="other", next_payment_date="2026-01-01")).status_code == 404


def test_collisions_flags_and_manual_reset(env, monkeypatch):
    client, sessions, _, _ = env
    with sessions.begin() as db:
        db.add(ManualSubscription(client_id="c", merchant_name=" service ", amount=90, period_days=30, category="other", simulation_base_date="2026-05-01"))
        db.add(UserAction(client_id="c", merchant_name="Service", action_type="mute_notifications"))
        db.add(UserAction(client_id="c", merchant_name="Service", action_type="mark_important"))
    sub = listing(client)[0]
    assert len(listing(client)) == 1 and sub["is_manual"] and sub["amount"] == 90 and sub["is_muted"] and sub["is_important"]
    assert len(client.get(BASE + "/analytics").json()["top_3"]) == 1
    assert all(n["type"] == "summary" for n in client.get(BASE + "/notifications").json()["notifications"])
    body = dict(merchant_name="SERVICE", amount=1, period_days=30, category="other")
    assert client.post(BASE + "/subscriptions/manual", json=body).status_code == 409
    assert client.post('/api/v1/clients/another/subscriptions/manual', json=body).status_code == 201
    assert edit(client).json()["is_manual"]
    monkeypatch.setattr(main, "get_simulation_today", lambda: datetime(2026, 6, 1))
    reset = client.delete(BASE + "/subscriptions/override", params={"merchant_name":"service"}).json()
    assert reset["next_payment_date"] == "2026-05-31" and reset["amount"] == 90
    assert client.post(BASE + "/actions", json={"merchant_name":"Service", "action_type":"hide"}).status_code == 200
    assert not listing(client)
    assert edit(client).json()["is_hidden"]
    assert client.post(BASE + "/subscriptions/manual", json=body).status_code == 409
    assert client.post(BASE + "/actions", json={"merchant_name":" service ", "action_type":"unhide"}).status_code == 200
    assert len(listing(client)) == 1
    with sessions() as db:
        assert db.query(ManualSubscription).filter_by(client_id='c').count() == 1
        assert db.query(SubscriptionCache).count() == 1


def test_trial_and_unused_projection(env):
    client, sessions, _, _ = env
    with sessions.begin() as db:
        db.query(SubscriptionCache).first().status = "possibly_unused"
    assert client.get(BASE + '/analytics').json()['potential_savings'] > 0
    edit(client, category="other")
    assert client.get(BASE + '/analytics').json()['potential_savings'] == 0
    assert not client.get(BASE + '/analytics').json()['recommendations']
    with sessions.begin() as db:
        db.query(SubscriptionCache).first().status = "trial_ending"
    edit(client, next_payment_date="2026-07-01")
    assert not any(n['type'] == 'trial_ending' for n in client.get(BASE + '/notifications').json()['notifications'])
    edit(client, next_payment_date="2026-05-23", amount=321)
    assert any('321' in n['text'] for n in client.get(BASE + '/notifications').json()['notifications'] if n['type'] == 'trial_ending')


def test_concurrent_create(env):
    client, sessions, _, _ = env
    body = dict(merchant_name="New", amount=1, period_days=30, category="other")
    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(pool.map(lambda _: client.post(BASE + '/subscriptions/manual', json=body).status_code, range(2)))
    assert sorted(codes) == [201, 409]
    with sessions() as db:
        assert db.query(ManualSubscription).filter_by(merchant_name="New").count() == 1


def test_migration_twice(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.sqlite'}")
    with engine.begin() as con:
        con.execute(text("CREATE TABLE manual_subscriptions (client_id VARCHAR NOT NULL, merchant_name VARCHAR NOT NULL, amount FLOAT NOT NULL, period_days INTEGER NOT NULL, category VARCHAR NOT NULL, created_at DATETIME, PRIMARY KEY (client_id, merchant_name))"))
        con.execute(text("INSERT INTO manual_subscriptions VALUES ('c', 'legacy', 10, 30, 'other', NULL)"))
    migrate(engine, date(2026, 5, 1))
    migrate(engine, date(2026, 6, 1))
    with engine.connect() as con:
        row = con.execute(text("SELECT amount, simulation_base_date FROM manual_subscriptions")).one()
        assert row == (10, '2026-05-01')
    engine.dispose()


def test_rebuild_skip_disappear_reappear_and_latest_reset(env, monkeypatch):
    client, sessions, engine, tmp_path = env
    assert edit(client).status_code == 200
    client.post(BASE + '/actions', json={"merchant_name":"Service", "action_type":"mark_important"})
    client.post(BASE + '/subscriptions/manual', json=dict(merchant_name='manual', amount=20, period_days=30, category='other'))
    tx = tmp_path / 'transactions.csv'
    tx.write_text('fixture')
    calls = []
    def pipeline(path):
        calls.append(path)
        return {'c': [Subscription(client_id='c', merchant_name='Service', category='gaming', amount=999,
            price_history=[(date(2026, 4, 1), 100), (date(2026, 5, 1), 200)], period_days=30,
            first_payment_date=date(2026, 4, 1), last_payment_date=date(2026, 5, 1), next_payment_date=date(2026, 5, 23),
            n_payments=2, status='price_increased', confidence='high', reasons=['evidence'], ml_probability=.9)]}
    monkeypatch.setattr(init_db, 'run_pipeline', pipeline)
    db_path = tmp_path / 'db.sqlite'
    os.utime(tx, (db_path.stat().st_mtime + 10, db_path.stat().st_mtime + 10))
    init_db.main(engine, tx)
    assert len(calls) == 1
    with sessions() as db:
        assert db.query(SubscriptionCache).one().amount == 999
        assert db.query(ManualSubscription).count() == db.query(SubscriptionOverride).count() == db.query(UserAction).count() == 1
    assert next(s for s in listing(client) if s['merchant_name'] == 'Service')['amount'] == 450
    os.utime(tx, (1, 1))
    init_db.main(engine, tx)
    assert len(calls) == 1
    with sessions.begin() as db:
        db.query(SubscriptionCache).delete()
    assert all(s['merchant_name'] != 'Service' for s in listing(client))
    assert client.delete(BASE + '/subscriptions/override', params={'merchant_name':'Service'}).status_code == 404
    with sessions.begin() as db:
        db.add(cache(amount=999))
    assert next(s for s in listing(client) if s['merchant_name'] == 'Service')['amount'] == 450
    reset = client.delete(BASE + '/subscriptions/override', params={'merchant_name':'Service'}).json()
    assert reset['amount'] == 999 and reset['is_important'] and not reset['is_edited']


def test_rejected_and_undo_legacy_flags(env):
    client, sessions, _, _ = env
    with sessions.begin() as db:
        db.add(ManualSubscription(client_id='c', merchant_name=' service ', amount=90,
                                  period_days=30, category='other', simulation_base_date='2026-05-01'))
        db.add(UserAction(client_id='c', merchant_name='Service', action_type='mark_false_positive'))
    assert listing(client) == []
    assert listing(client, True)[0]['is_false_positive']
    assert edit(client).json()['is_false_positive']
    assert client.delete(BASE + '/subscriptions/override', params={'merchant_name':'SERVICE'}).json()['is_false_positive']
    assert client.post(BASE + '/subscriptions/manual', json=dict(merchant_name=' service ', amount=1, period_days=30, category='other')).status_code == 409
    assert client.post(BASE + '/actions', json=dict(merchant_name=' service ', action_type='unhide')).status_code == 200
    assert not listing(client)[0]['is_false_positive']


def test_app_startup_migrates_isolated_database(env, monkeypatch):
    _, _, engine, _ = env
    monkeypatch.setattr(main, 'get_engine', lambda: engine)
    with TestClient(main.app) as client:
        assert client.get(BASE + '/subscriptions').status_code == 200


def test_large_amount_validation_and_state_preservation(env):
    import math
    import sys

    client, sessions, _, _ = env
    before = listing(client)
    huge = sys.float_info.max
    for period in (1, 30):
        result = client.post(BASE + '/subscriptions/manual', json={
            'merchant_name': 'huge', 'amount': huge, 'period_days': period, 'category': 'other',
        })
        assert result.status_code == 400
        assert edit(client, amount=huge, period_days=period).status_code == 400
        assert listing(client) == before
    with sessions() as db:
        assert db.query(ManualSubscription).count() == 0
        assert db.query(SubscriptionOverride).count() == 0

    # A large amount whose actual monthly result fits must remain usable.
    assert edit(client, amount=huge, period_days=366).status_code == 200
    for path in ('/subscriptions', '/analytics', '/notifications'):
        result = client.get(BASE + path)
        assert result.status_code == 200
    assert math.isfinite(listing(client)[0]['monthly_amount'])
    assert math.isfinite(client.get(BASE + '/analytics').json()['monthly_total'])
    saved = listing(client)
    assert edit(client, amount=huge, period_days=1).status_code == 400
    assert listing(client) == saved
    with sessions() as db:
        assert db.query(SubscriptionOverride).one().amount == huge


def test_large_aggregate_hidden_reset_and_history(env):
    client, sessions, _, _ = env
    add = lambda name, amount, period: client.post(BASE + '/subscriptions/manual', json={
        'merchant_name': name, 'amount': amount, 'period_days': period, 'category': 'other',
    })
    assert edit(client, amount=9e307, period_days=30).status_code == 200
    assert add('one', 8e307, 30).status_code == 201
    before = listing(client, True)
    # All individual month amounts are finite; their combination is not.
    assert add('two', 1e307, 30).status_code == 400
    assert edit(client, amount=1e308, period_days=30).status_code == 400
    assert listing(client, True) == before
    client.post(BASE + '/actions', json={'merchant_name':'one', 'action_type':'hide'})
    assert add('two', 1e307, 30).status_code == 400
    assert client.post(BASE + '/actions', json={'merchant_name':'one', 'action_type':'unhide'}).status_code == 200
    assert client.get(BASE + '/analytics').status_code == 200
    with sessions() as db:
        assert db.query(ManualSubscription).count() == 1
        assert db.query(SubscriptionOverride).one().amount == 9e307

    # History sums are checked independently of monthly normalisation.
    second = '/api/v1/clients/second/subscriptions/manual'
    body = {'merchant_name':'one', 'amount':1e308, 'period_days':366, 'category':'other'}
    assert client.post(second, json=body).status_code == 201
    body['merchant_name'] = 'two'
    assert client.post(second, json=body).status_code == 400
    assert client.get('/api/v1/clients/second/analytics').status_code == 200


def test_large_historical_median_is_finite():
    import math
    assert math.isfinite(analytics._historical_median([1e308, 1e308]))
    assert analytics._historical_median([1e308, 1e308]) == 1e308
    assert analytics._historical_median([100, 200]) == 150


def test_reserve_original_value_for_reset(env):
    client, _, _, _ = env
    body = {'merchant_name':'large', 'amount':9e307, 'period_days':30, 'category':'other'}
    assert client.post(BASE + '/subscriptions/manual', json=body).status_code == 201
    assert edit(client, merchant_name='large', amount=1, period_days=30).status_code == 200
    body.update(merchant_name='second', amount=9e307)
    assert client.post(BASE + '/subscriptions/manual', json=body).status_code == 400
    reset = client.delete(BASE + '/subscriptions/override', params={'merchant_name':'large'})
    assert reset.status_code == 200 and reset.json()['amount'] == 9e307
    assert client.get(BASE + '/analytics').status_code == 200


@pytest.mark.parametrize('mode', ['effective', 'reset', 'history'])
def test_rebuild_rejects_nonfinite_aggregates_atomically(env, monkeypatch, mode):
    client, sessions, engine, tmp_path = env
    assert edit(client, amount=9e307 if mode == 'effective' else 1, period_days=30).status_code == 200
    if mode == 'history':
        assert client.post(BASE + '/subscriptions/manual', json={
            'merchant_name': 'manual', 'amount': 1e308, 'period_days': 366, 'category': 'other',
        }).status_code == 201
    else:
        assert client.post(BASE + '/subscriptions/manual', json={
            'merchant_name': 'manual', 'amount': 8e307, 'period_days': 30, 'category': 'other',
        }).status_code == 201
    assert client.post(BASE + '/actions', json={'merchant_name': 'Service', 'action_type': 'mark_important'}).status_code == 200
    before = listing(client, True)
    tx = tmp_path / 'rebuild.csv'
    tx.write_text('fixture')
    os.utime(tx, (os.stat(engine.url.database).st_mtime + 10,) * 2)
    history = [(date(2026, 5, 2), 1e308)] if mode == 'history' else [(date(2026, 4, 1), 100)]
    amount = 1e308 if mode == 'reset' else 200
    new = Subscription(client_id='c', merchant_name='Service', category='gaming', amount=amount,
        price_history=history, period_days=30, first_payment_date=date(2026, 4, 1),
        last_payment_date=date(2026, 5, 1), next_payment_date=date(2026, 5, 23),
        n_payments=len(history), status='active', confidence='high', reasons=['new'], ml_probability=.9)
    calls = []
    def pipeline(path):
        calls.append(path)
        if mode == 'effective':
            from dataclasses import replace
            return {'c': [new, replace(new, merchant_name='new service', amount=1e307)]}
        return {'c': [new]}
    monkeypatch.setattr(init_db, 'run_pipeline', pipeline)
    with pytest.raises(ValueError, match='c'):
        init_db.main(engine, tx)
    assert calls == [str(tx)]
    assert listing(client, True) == before
    assert client.get(BASE + '/analytics').status_code == 200
    with sessions() as db:
        assert db.query(SubscriptionCache).one().amount == 200
        assert db.query(SubscriptionOverride).count() == 1
        assert db.query(ManualSubscription).count() == 1
        assert db.query(UserAction).count() == 1


def test_rebuild_reappearing_override_and_hidden_record(env, monkeypatch):
    from dataclasses import replace

    client, sessions, engine, tmp_path = env
    assert edit(client, amount=9e307, period_days=30).status_code == 200
    assert client.post(BASE + '/subscriptions/manual', json={
        'merchant_name': 'manual', 'amount': 8e307, 'period_days': 30, 'category': 'other',
    }).status_code == 201
    assert client.post(BASE + '/actions', json={'merchant_name': 'manual', 'action_type': 'hide'}).status_code == 200
    with sessions.begin() as db:
        db.query(SubscriptionCache).delete()
        db.add(cache(name='survivor', amount=50))
    before = listing(client, True)
    tx = tmp_path / 'rebuild.csv'
    tx.write_text('fixture')
    os.utime(tx, (os.stat(engine.url.database).st_mtime + 10,) * 2)
    new = Subscription(client_id='c', merchant_name=' service ', category='gaming', amount=200,
        price_history=[(date(2026, 4, 1), 100)], period_days=30, first_payment_date=date(2026, 4, 1),
        last_payment_date=date(2026, 4, 1), next_payment_date=date(2026, 5, 23), n_payments=1,
        status='active', confidence='high', reasons=[], ml_probability=.9)
    monkeypatch.setattr(init_db, 'run_pipeline', lambda _: {'c': [new, replace(new, merchant_name='new', amount=1e307)]})
    with pytest.raises(ValueError, match='c'):
        init_db.main(engine, tx)
    assert listing(client, True) == before
    with sessions() as db:
        assert db.query(SubscriptionCache).one().merchant_name == 'survivor'
        assert db.query(SubscriptionOverride).count() == 1
        assert db.query(UserAction).count() == 1


@pytest.mark.parametrize('amount,expected', [(100, '100'), (100.5, '100,50'), (100.01, '100,01'), (0.01, '0,01')])
def test_money_formatter(amount, expected):
    assert analytics.format_money(amount) == expected


@pytest.mark.parametrize('days,phrase', [(0, 'Сегодня'), (1, 'Завтра'), (3, 'Через 3 дня'), (6, 'Через 6 дней')])
def test_fractional_upcoming_notifications(env, days, phrase):
    from datetime import timedelta
    client, _, _, _ = env
    target = (TODAY.date() + timedelta(days=days)).isoformat()
    assert edit(client, amount=123.45, next_payment_date=target).status_code == 200
    notifications = client.get(BASE + '/notifications').json()['notifications']
    text = next(n['text'] for n in notifications if n['type'] == 'upcoming_payment')
    assert phrase in text and '123,45' in text


def test_fractional_price_history_reasons_summary_and_delta(env):
    client, sessions, _, _ = env
    history = [{'date':'2026-04-01', 'amount':100.25}, {'date':'2026-05-01', 'amount':200.75}]
    original_reason = 'Цена выросла с 100 ₽ до 201 ₽ (+100 ₽, +100%)'
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.price_history_json = json.dumps(history)
        row.reasons_json = json.dumps([original_reason, 'Другая причина'])
    assert edit(client, amount=450.25, period_days=30).status_code == 200
    sub = listing(client)[0]
    assert sub['price_history'] == history
    assert sub['reasons'] == ['Цена выросла с 100,25 ₽ до 200,75 ₽ (+100,50 ₽, +100%)', 'Другая причина']
    alerts = client.get(BASE + '/notifications').json()['notifications']
    price = next(n['text'] for n in alerts if n['type'] == 'price_increased')
    assert '100,25' in price and '200,75' in price and '450,25' not in price
    info = client.get(BASE + '/analytics').json()
    summary = next(n['text'] for n in alerts if n['type'] == 'summary')
    assert analytics.format_money(info['monthly_total']) in summary
    assert info['monthly_delta_rub'] == 356.6
    assert info['monthly_delta_text'] == '+356,60 ₽ за месяц'
    with sessions() as db:
        assert json.loads(db.query(SubscriptionCache).one().reasons_json)[0] == original_reason
    assert client.delete(BASE + '/subscriptions/override', params={'merchant_name':'Service'}).json()['reasons'] == sub['reasons']


def test_trial_fractional_historical_reasons_and_effective_notification(env):
    client, sessions, _, _ = env
    history = [{'date':'2026-02-01', 'amount':200.25}, {'date':'2026-03-01', 'amount':200.75}, {'date':'2026-05-01', 'amount':1.25}]
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.status = 'trial_ending'
        row.n_payments = 3
        row.price_history_json = json.dumps(history)
        row.reasons_json = json.dumps(['Обнаружен пробный период: последнее списание составило 1 ₽',
                                      'Первое полное списание 200 ₽ ожидается через 1 дн.'])
    assert edit(client, amount=321.45, next_payment_date='2026-05-23').status_code == 200
    sub = listing(client)[0]
    assert sub['reasons'] == ['Обнаружен пробный период: последнее списание составило 1,25 ₽',
                              'Исторический прогноз: первое полное списание 200,50 ₽ ожидалось 2026-05-23.']
    alert = next(n for n in client.get(BASE + '/notifications').json()['notifications'] if n['type'] == 'trial_ending')
    assert '321,45' in alert['text'] and '200,50' not in alert['text']


def test_pending_trial_fractional_expected_and_legacy_reasons(env):
    client, sessions, _, _ = env
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.status = 'trial_ending'
        row.amount = 299.55
        row.n_payments = 1
        row.price_history_json = json.dumps([{'date':'2026-05-01', 'amount':0.55}])
        row.reasons_json = json.dumps(['Обнаружен пробный период: последнее списание составило 1 ₽',
                                      'Первое полное списание 300 ₽ ожидается через 1 дн.', 'Иная причина 10 ₽'])
    assert edit(client, amount=500.75).status_code == 200
    assert listing(client)[0]['reasons'] == ['Обнаружен пробный период: последнее списание составило 0,55 ₽',
        'Исторический прогноз: первое полное списание 299,55 ₽ ожидалось 2026-05-23.', 'Иная причина 10 ₽']


def test_fractional_recommendation_and_negative_delta(env):
    client, sessions, _, _ = env
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.status = 'possibly_unused'
        row.price_history_json = json.dumps([{'date':'2026-04-01', 'amount':200.75}])
        row.reasons_json = json.dumps(['Свидетельство'])
    assert edit(client, amount=100.25, period_days=30, category='gaming').status_code == 200
    result = client.get(BASE + '/analytics').json()
    assert result['potential_savings'] == result['recommendations'][0]['monthly_amount'] == 101.72
    assert result['recommendations'][0]['reasons'] == ['Свидетельство']
    assert result['monthly_delta_rub'] == -99.03
    assert result['monthly_delta_text'] == '-99,03 ₽ за месяц'


def test_trial_historical_forecast_stable_after_edit_and_reset(env):
    client, sessions, _, _ = env
    history = [{'date': '2026-05-01', 'amount': 1.25}]
    reasons = ['Обнаружен пробный период: последнее списание составило 1 ₽',
               'Первое полное списание 200 ₽ ожидается через 1 дн.']
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.status = 'trial_ending'
        row.n_payments = 1
        row.amount = 200.75
        row.price_history_json = json.dumps(history)
        row.reasons_json = json.dumps(reasons)
    before = listing(client)[0]
    forecast = 'Исторический прогноз: первое полное списание 200,75 ₽ ожидалось 2026-05-23.'
    assert forecast in before['reasons']
    response = edit(client, amount=350.25, next_payment_date='2026-07-01')
    assert response.status_code == 200
    changed = response.json()
    assert changed['reasons'] == before['reasons'] and changed['price_history'] == history
    assert changed['next_payment_date'] == '2026-07-01'
    assert not any(n['type'] == 'trial_ending' for n in client.get(BASE + '/notifications').json()['notifications'])
    reset = client.delete(BASE + '/subscriptions/override', params={'merchant_name': 'Service'}).json()
    assert reset == before
    assert any(n['type'] == 'trial_ending' for n in client.get(BASE + '/notifications').json()['notifications'])
    with sessions() as db:
        row = db.query(SubscriptionCache).one()
        assert json.loads(row.reasons_json) == reasons and json.loads(row.price_history_json) == history


def test_pending_trial_uses_reference_amount_despite_previous_full_payment(env):
    client, sessions, _, _ = env
    history = [{'date': '2026-04-01', 'amount': 100}, {'date': '2026-05-01', 'amount': 1}]
    reasons = ['Обнаружен пробный период: последнее списание составило 1 ₽',
               'Первое полное списание 299 ₽ ожидается через 1 дн.']
    with sessions.begin() as db:
        row = db.query(SubscriptionCache).one()
        row.status = 'trial_ending'
        row.n_payments = 2
        row.amount = 299
        row.price_history_json = json.dumps(history)
        row.reasons_json = json.dumps(reasons)
    before = listing(client)[0]
    assert 'Исторический прогноз: первое полное списание 299 ₽ ожидалось 2026-05-23.' in before['reasons']
    result = edit(client, amount=400, next_payment_date='2026-07-01')
    assert result.status_code == 200
    assert result.json()['reasons'] == before['reasons']
    assert result.json()['price_history'] == history
    reset = client.delete(BASE + '/subscriptions/override', params={'merchant_name': 'Service'})
    assert reset.status_code == 200 and reset.json() == before
    with sessions() as db:
        row = db.query(SubscriptionCache).one()
        assert json.loads(row.reasons_json) == reasons
        assert json.loads(row.price_history_json) == history
