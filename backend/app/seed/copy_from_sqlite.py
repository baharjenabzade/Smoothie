"""One-time move of an existing SQLite database into the configured DATABASE_URL (e.g. Postgres).

Run after `alembic upgrade head` and before the seed:
    MIGRATE_FROM=sqlite:////data/smoothie.db python -m app.seed.copy_from_sqlite

Safe to leave in the start command: it does nothing unless MIGRATE_FROM is set, and it refuses
to copy into a database that already has users, so restarts never duplicate or overwrite data.
"""
import os
import sys

from sqlalchemy import create_engine, func, inspect, select, text

from app.db import Base, engine as target
import app.models  # noqa: F401  (registers every table on Base.metadata)


def copy(source_url: str) -> int:
    source = create_engine(source_url)
    users = Base.metadata.tables["users"]
    with target.connect() as dst:
        if dst.scalar(select(func.count()).select_from(users)):
            print("copy_from_sqlite: target already has users, skipping")
            return 0
    src_tables = set(inspect(source).get_table_names())
    total = 0
    with source.connect() as src, target.begin() as dst:
        for table in Base.metadata.sorted_tables:  # parents before children, so foreign keys hold
            if table.name not in src_tables:
                continue
            src_cols = {c["name"] for c in inspect(source).get_columns(table.name)}
            cols = [c for c in table.columns if c.name in src_cols]
            pk = list(table.primary_key.columns)
            rows = src.execute(select(*cols).order_by(*pk)).mappings()  # id order keeps self-references valid
            batch = []
            for row in rows:
                batch.append(dict(row))
                if len(batch) == 1000:
                    dst.execute(table.insert(), batch)
                    total += len(batch)
                    batch = []
            if batch:
                dst.execute(table.insert(), batch)
                total += len(batch)
        if dst.dialect.name == "postgresql":
            # rows came in with their ids, so move each id sequence past the highest one
            for table in Base.metadata.sorted_tables:
                if "id" in table.c and table.c.id.autoincrement in (True, "auto") and len(table.primary_key.columns) == 1:
                    dst.execute(text(
                        f"SELECT setval(pg_get_serial_sequence('{table.name}', 'id'), "
                        f"COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM {table.name}"))
    print(f"copy_from_sqlite: copied {total} rows")
    return total


if __name__ == "__main__":
    url = os.environ.get("MIGRATE_FROM", "").strip()
    if not url:
        sys.exit(0)
    copy(url)
