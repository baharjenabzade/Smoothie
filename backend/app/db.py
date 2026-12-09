from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    sqlite = url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if sqlite else {}
    # Default pool (5+10, 30 s wait) ran dry at ~100 concurrent users and async
    # routes then blocked the event loop while waiting. Size it past FastAPI's
    # 40-thread pool and fail fast instead of freezing the server.
    if url in ("sqlite://", "sqlite:///:memory:"):
        pool = {}
    elif sqlite:
        pool = {"pool_size": 20, "max_overflow": 60, "pool_timeout": 10}
    else:  # Postgres runs writes in parallel, so fewer connections go further; stay under small hosted plans' limits
        pool = {"pool_size": 10, "max_overflow": 20, "pool_timeout": 10}
    engine = create_engine(url, connect_args=connect_args, pool_pre_ping=True, **pool)
    if sqlite:
        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")  # enforce ON DELETE CASCADE in SQLite
            cur.execute("PRAGMA journal_mode=WAL")  # readers don't wait for the writer
            cur.execute("PRAGMA synchronous=NORMAL")  # safe with WAL, far fewer fsyncs
            cur.execute("PRAGMA busy_timeout=5000")  # queue writers instead of "database is locked"
            cur.close()
    return engine


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
