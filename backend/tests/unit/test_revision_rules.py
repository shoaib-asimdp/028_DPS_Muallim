"""MU-057: which results a revision can take (pure rules)."""

from datetime import timedelta

from app.models import RevisionStatus
from app.services.revision import result_problems, today

TODAY = today()


def fields(problems: list[tuple[str, str]]) -> list[str]:
    return [field for field, _ in problems]


def test_done_takes_a_rating_and_a_day_up_to_today() -> None:
    assert result_problems(RevisionStatus.DONE, TODAY, {"quality_rating": 5}) == []
    assert result_problems(RevisionStatus.DONE, TODAY, {"completed_on": TODAY}) == []
    late = {"completed_on": TODAY + timedelta(days=2)}
    assert fields(result_problems(RevisionStatus.DONE, TODAY, late)) == ["completed_on"]


def test_only_done_is_rated_or_has_a_day_done() -> None:
    changes = {"quality_rating": 3, "completed_on": TODAY}
    for status in (RevisionStatus.MISSED, RevisionStatus.CANCELLED, RevisionStatus.PENDING):
        assert sorted(fields(result_problems(status, TODAY, changes))) == [
            "completed_on",
            "quality_rating",
        ]


def test_missed_only_once_the_day_has_come() -> None:
    assert result_problems(RevisionStatus.MISSED, TODAY, {}) == []
    assert result_problems(RevisionStatus.MISSED, TODAY + timedelta(days=1), {}) == []  # slack
    later = TODAY + timedelta(days=2)
    assert fields(result_problems(RevisionStatus.MISSED, later, {})) == ["status"]
    assert result_problems(RevisionStatus.CANCELLED, later, {}) == []
