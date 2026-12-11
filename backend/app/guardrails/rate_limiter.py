"""In-memory per-IP rate limiter and daily live-LLM budget cap."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from datetime import UTC, datetime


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
