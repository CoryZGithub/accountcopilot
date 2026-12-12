"""A private, disposable copy of the demo data for each visitor."""

from __future__ import annotations

import shutil
import time
from collections import OrderedDict
from collections.abc import Callable
from contextlib import suppress
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock

from app.db.seed import seed_demo_data
from app.db.session import DatabaseManager


@dataclass
class _Sandbox:
    db: DatabaseManager
    path: Path
    last_used: float


class SandboxStore:
    """Maps the sandbox ID in a signed session token to its own SQLite file.

    A missing sandbox is recreated from the seed data, so a token stays usable after
    its copy expires or the server restarts. The visitor just sees default data again.
    """

    def __init__(
        self,
        idle_seconds: float = 30 * 60,
        max_sandboxes: int = 200,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.idle_seconds = idle_seconds
        self.max_sandboxes = max_sandboxes
        self._clock = clock
        self._lock = Lock()
        self._sandboxes: OrderedDict[str, _Sandbox] = OrderedDict()  # Least recently used first
        self._dir = TemporaryDirectory(prefix="accountcopilot-", ignore_cleanup_errors=True)
        self._template = Path(self._dir.name) / "template.db"
        template = DatabaseManager(f"sqlite:///{self._template.as_posix()}", pooled=False)
        template.create_tables()
        with template.session_factory() as session:
            seed_demo_data(session)

    def __len__(self) -> int:
        return len(self._sandboxes)

    def get(self, sandbox_id: str) -> DatabaseManager:
        """Return the visitor's database, creating a freshly seeded one if needed."""
        with self._lock:
            now = self._clock()
            self._remove_expired(now)
            sandbox = self._sandboxes.get(sandbox_id)
            if sandbox is None:
                while len(self._sandboxes) >= self.max_sandboxes:
                    self._remove_oldest()
                path = Path(self._dir.name) / f"sandbox-{sandbox_id}.db"
                shutil.copyfile(self._template, path)
                # Unpooled, so an idle copy holds no open file and can be deleted.
                db = DatabaseManager(f"sqlite:///{path.as_posix()}", pooled=False)
                sandbox = self._sandboxes[sandbox_id] = _Sandbox(db, path, now)
            sandbox.last_used = now
            self._sandboxes.move_to_end(sandbox_id)
            return sandbox.db

    def _remove_expired(self, now: float) -> None:
        while self._sandboxes:
            oldest = next(iter(self._sandboxes.values()))
            if now - oldest.last_used < self.idle_seconds:
                return
            self._remove_oldest()

    def _remove_oldest(self) -> None:
        _, sandbox = self._sandboxes.popitem(last=False)
        with suppress(OSError):  # Windows refuses while a request still has the file open.
            sandbox.path.unlink()
