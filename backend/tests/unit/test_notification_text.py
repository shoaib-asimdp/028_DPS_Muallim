"""MU-058: notification text helpers."""

from dataclasses import dataclass
from datetime import date

from app.services.notifications import DASH, clip, day_text, portion_text

NAMES = {2: "Al-Baqarah", 78: "An-Naba", 79: "An-Nazi'at"}


@dataclass
class P:
    surah_from: int | None = None
    ayah_from: int | None = None
    surah_to: int | None = None
    ayah_to: int | None = None
    page_from: int | None = None
    page_to: int | None = None
    book_lesson: int | None = None
    portion_text: str | None = None


def test_portions_read_like_the_app() -> None:
    assert portion_text(P(2, 1, 2, 5), NAMES) == f"Al-Baqarah 1{DASH}5"
    assert portion_text(P(78, 4, 78, None), NAMES) == "An-Naba 4"
    assert portion_text(P(78, 1, 79, 10), NAMES) == f"An-Naba 1 {DASH} An-Nazi'at 10"
    assert portion_text(P(1), {}) == "Surah 1"
    assert portion_text(P(page_from=21, page_to=22), NAMES) == f"Pages 21{DASH}22"
    assert portion_text(P(page_from=3, page_to=3), NAMES) == "Page 3"
    assert portion_text(P(book_lesson=7, portion_text="Madd"), NAMES) == "Lesson 7 · Madd"
    assert portion_text(P(), NAMES) == ""


def test_clip_and_dates() -> None:
    assert clip("  a   b ", 10) == "a b"
    assert clip("x" * 20, 10) == "x" * 9 + "…"
    assert day_text(date(2026, 3, 1)) == "1 Mar 2026"
