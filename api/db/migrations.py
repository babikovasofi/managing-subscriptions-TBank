"""Minimal additive SQLite migration for stable manual subscription dates."""

from datetime import date

from sqlalchemy import Engine, inspect, text

from api.db.models import Base


def migrate(engine: Engine, simulation_today: date) -> None:
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        columns = {column['name'] for column in inspect(connection).get_columns('manual_subscriptions')}
        if 'simulation_base_date' not in columns:
            connection.execute(text('ALTER TABLE manual_subscriptions ADD COLUMN simulation_base_date VARCHAR'))
        connection.execute(
            text('UPDATE manual_subscriptions SET simulation_base_date = :today WHERE simulation_base_date IS NULL'),
            {'today': simulation_today.isoformat()},
        )
