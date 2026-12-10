"""In-memory sliding-window rate limit (MU-062), used for sign-in attempts per address.

The API runs as one process behind Caddy, so a per-process window is enough. It complements
the per-account lockout (MU-008): the lockout stops guessing one account's password, this
stops one address trying many accounts.
"""

import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable

MAX_KEYS = 10_000  # bound memory: the least recently seen addresses are forgotten first


class RateLimiter:
    def __init__(
        self, limit: int, window_seconds: float, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self.limit = limit
        self.window = window_seconds
        self.clock = clock
        self._events: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()

    def hit(self, key: str) -> float | None:
        """Record an attempt for ``key``. Returns ``None`` when allowed, otherwise the
        seconds until the next attempt would be allowed (the attempt is not recorded)."""
        if self.limit <= 0:
            return None
        now = self.clock()
        with self._lock:
            events = self._events.get(key)
            if events is None:
                events = self._events[key] = deque()
                if len(self._events) > MAX_KEYS:
                    self._events.popitem(last=False)
            self._events.move_to_end(key)
            while events and events[0] <= now - self.window:
                events.popleft()
            if len(events) >= self.limit:
                return max(events[0] + self.window - now, 0.0)
            events.append(now)
            return None
