"""SQLAlchemy engine and session management (SQLite default, Postgres-ready)."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool, StaticPool

from app.db.models import Base


def build_engine(database_url: str, pooled: bool = True) -> Engine:
    """Create a SQLAlchemy engine configured cleanly for SQLite or Postgres."""
    connect_args: dict[str, object] = {}
    kwargs: dict[str, object] = {"future": True}
    if not pooled:
        kwargs["poolclass"] = NullPool
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        if ":memory:" in database_url:
            kwargs["poolclass"] = StaticPool
    return create_engine(database_url, connect_args=connect_args, **kwargs)


class DatabaseManager:
    """Holds engine and sessionmaker lifecycle cleanly for app startup and tests."""

    def __init__(self, database_url: str, pooled: bool = True) -> None:
        self.database_url = database_url
        self.engine = build_engine(database_url, pooled)
        self.session_factory = sessionmaker(
            bind=self.engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
        )

    def create_tables(self) -> None:
        Base.metadata.create_all(bind=self.engine)

    def get_session(self) -> Generator[Session, None, None]:
        session = self.session_factory()
        try:
            yield session
        finally:
            session.close()
