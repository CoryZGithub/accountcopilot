"""In-memory per-IP rate limiter and daily live-LLM budget cap."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from datetime import UTC, datetime
from math import ceil

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.db.models import HaikuSpend


class HaikuBudget:
    """Reserve before each API request, including follow-ups after tool calls."""

    # Covers a standard 100k input request plus the connector's 2048-token output limit.
    reserve_micro_usd = 12_000

    def __init__(self, sessions: sessionmaker[Session], limit_usd: float) -> None:
        self.sessions = sessions
        self.limit = int(limit_usd * 1_000_000)

    def reserve(self) -> str | None:
        month = datetime.now(UTC).strftime("%Y-%m")
        with self.sessions() as session:
            if session.get(HaikuSpend, month) is None:
                session.add(HaikuSpend(month=month))
                try:
                    session.commit()
                except IntegrityError:
                    session.rollback()  # Another worker initialized the same month.
            result = session.execute(
                update(HaikuSpend)
                .where(HaikuSpend.month == month, HaikuSpend.micro_usd <= self.limit - self.reserve_micro_usd)
                .values(micro_usd=HaikuSpend.micro_usd + self.reserve_micro_usd)
            )
            session.commit()
            return month if result.rowcount else None

    def settle(self, month: str, cost_usd: float) -> None:
        # Leave the reservation in place when a request fails without reporting usage.
        adjustment = ceil(cost_usd * 1_000_000) - self.reserve_micro_usd
        with self.sessions.begin() as session:
            session.execute(
                update(HaikuSpend)
                .where(HaikuSpend.month == month)
                .values(micro_usd=HaikuSpend.micro_usd + adjustment)
            )


class UsageBudgetGuard:
    """Protects public portfolio deployments from runaway API usage."""

    def __init__(self, per_ip_per_hour: int = 30, daily_live_cap: int = 200) -> None:
        self.per_ip_per_hour = per_ip_per_hour
        self.daily_live_cap = daily_live_cap
        self._ip_requests: dict[str, deque[float]] = defaultdict(deque)
        self._daily_date: str = self._today()
        self._daily_live_count: int = 0

    @staticmethod
    def _today() -> str:
        return datetime.now(UTC).strftime("%Y-%m-%d")

    def check_ip_rate_limit(self, client_ip: str) -> tuple[bool, int]:
        """Return (allowed, remaining_in_window) for a 1-hour sliding window."""
        now = time.time()
        window_start = now - 3600.0
        bucket = self._ip_requests[client_ip]
        while bucket and bucket[0] < window_start:
            bucket.popleft()
        if len(bucket) >= self.per_ip_per_hour:
            return False, 0
        bucket.append(now)
        return True, max(0, self.per_ip_per_hour - len(bucket))

    def consume_live_quota(self) -> bool:
        """Return True if a live LLM request is within the daily global budget."""
        today = self._today()
        if today != self._daily_date:
            self._daily_date = today
            self._daily_live_count = 0
        if self._daily_live_count >= self.daily_live_cap:
            return False
        self._daily_live_count += 1
        return True

    def reset(self) -> None:
        self._ip_requests.clear()
        self._daily_live_count = 0
