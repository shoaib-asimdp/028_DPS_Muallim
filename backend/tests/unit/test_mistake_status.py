"""MU-056: a mistake's status follows its latest check by date, not by entry order."""

from datetime import UTC, date, datetime

from app.models import CorrectionResult, MistakeCorrection, MistakeStatus
from app.services.mistakes import status_after


def check(result: CorrectionResult, day: int, entered: int) -> MistakeCorrection:
    return MistakeCorrection(
        result=result,
        checked_on=date(2026, 3, day),
        created_at=datetime(2026, 3, 20, entered, tzinfo=UTC),
    )


def test_no_checks_means_open() -> None:
    assert status_after([]) == (MistakeStatus.OPEN, None)


def test_each_result_gives_its_status() -> None:
    assert status_after([check(CorrectionResult.IMPROVING, 5, 1)]) == (
        MistakeStatus.IMPROVING,
        None,
    )
    assert status_after([check(CorrectionResult.CORRECTED, 5, 1)]) == (
        MistakeStatus.CORRECTED,
        date(2026, 3, 5),
    )


def test_a_check_entered_later_for_an_earlier_day_does_not_win() -> None:
    corrected_first = check(CorrectionResult.CORRECTED, 10, 1)
    backdated = check(CorrectionResult.NOT_CORRECTED, 4, 2)  # entered later, older date
    assert status_after([backdated, corrected_first]) == (
        MistakeStatus.CORRECTED,
        date(2026, 3, 10),
    )


def test_same_day_checks_go_by_entry_order() -> None:
    first = check(CorrectionResult.CORRECTED, 10, 1)
    second = check(CorrectionResult.NOT_CORRECTED, 10, 2)  # recurred the same day
    assert status_after([first, second]) == (MistakeStatus.OPEN, None)


def test_recurrence_after_correction_reopens() -> None:
    checks = [
        check(CorrectionResult.IMPROVING, 2, 1),
        check(CorrectionResult.CORRECTED, 5, 2),
        check(CorrectionResult.NOT_CORRECTED, 9, 3),
    ]
    assert status_after(checks) == (MistakeStatus.OPEN, None)
