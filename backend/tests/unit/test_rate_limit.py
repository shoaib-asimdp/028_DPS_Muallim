"""MU-062: the sliding-window limiter behind the sign-in limit per address."""

import pytest

from app.core import rate_limit
from app.core.rate_limit import RateLimiter


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_allows_up_to_the_limit_then_says_how_long_to_wait() -> None:
    clock = Clock()
    limiter = RateLimiter(3, 60, clock)
    assert [limiter.hit("a") for _ in range(3)] == [None, None, None]
    clock.now += 10
    assert limiter.hit("a") == 50  # the first attempt leaves the window in 50 s


def test_the_window_slides_and_blocked_attempts_do_not_extend_it() -> None:
    clock = Clock()
    limiter = RateLimiter(2, 60, clock)
    limiter.hit("a")
    clock.now += 30
    limiter.hit("a")
    for _ in range(5):
        assert limiter.hit("a") is not None
    clock.now += 31  # the first attempt has left the window
    assert limiter.hit("a") is None
    assert limiter.hit("a") is not None


def test_addresses_are_counted_separately_and_zero_means_no_limit() -> None:
    limiter = RateLimiter(1, 60, Clock())
    assert limiter.hit("a") is None
    assert limiter.hit("b") is None
    assert limiter.hit("a") is not None
    unlimited = RateLimiter(0, 60, Clock())
    assert all(unlimited.hit("a") is None for _ in range(100))


def test_memory_is_bounded(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rate_limit, "MAX_KEYS", 3)
    limiter = RateLimiter(1, 60, Clock())
    for key in ("a", "b", "c", "d"):
        limiter.hit(key)
    assert list(limiter._events) == ["b", "c", "d"]
    assert limiter.hit("a") is None  # forgotten, so allowed again
