"""MU-053: the audit diff helper (pure; the portion rules are tested against the DB)."""

from app.services.progress import changed_values


def test_only_changed_fields_are_recorded() -> None:
    before = {"remarks": "Good", "quality_rating": 4, "ayah_to": 10}
    after = {"remarks": "Good", "quality_rating": 5, "ayah_to": 12}
    assert changed_values(before, after) == {
        "before": {"ayah_to": 10, "quality_rating": 4},
        "after": {"ayah_to": 12, "quality_rating": 5},
    }


def test_nothing_changed_records_nothing() -> None:
    assert changed_values({"a": 1}, {"a": 1}) is None
