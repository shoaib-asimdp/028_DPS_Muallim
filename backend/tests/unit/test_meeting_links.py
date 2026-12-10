"""MU-069: which meeting links are accepted, and what makes two links the same meeting."""

import pytest

from app.models import MeetingProvider
from app.services.meetings import MeetingRuleError, parse_link

ZOOM = MeetingProvider.ZOOM
MEET = MeetingProvider.GOOGLE_MEET


@pytest.mark.parametrize(
    ("raw", "stored", "key"),
    [
        (
            "https://us02web.zoom.us/j/81234567890?pwd=AbC123",
            "https://us02web.zoom.us/j/81234567890?pwd=AbC123",
            "zoom:j:81234567890",
        ),
        ("  https://zoom.us/j/123456789  ", "https://zoom.us/j/123456789", "zoom:j:123456789"),
        ("https://Zoom.US/my/Ustadh.Ali", "https://zoom.us/my/Ustadh.Ali", "zoom:my:ustadh.ali"),
        ("https://zoom.us/j/123456789#success", "https://zoom.us/j/123456789", "zoom:j:123456789"),
    ],
)
def test_zoom_links(raw: str, stored: str, key: str) -> None:
    assert parse_link(ZOOM, raw) == (stored, key)


@pytest.mark.parametrize(
    "raw",
    [
        "https://meet.google.com/abc-defg-hij",
        "https://meet.google.com/ABC-DEFG-HIJ/",
        "https://meet.google.com/abc-defg-hij?authuser=1&hs=122",
    ],
)
def test_meet_links_are_stored_plain(raw: str) -> None:
    assert parse_link(MEET, raw) == ("https://meet.google.com/abc-defg-hij", "meet:abc-defg-hij")


@pytest.mark.parametrize(
    ("provider", "raw"),
    [
        (ZOOM, "http://zoom.us/j/123456789"),
        (ZOOM, "https://zoom.us.evil.example/j/123456789"),
        (ZOOM, "https://evilzoom.us/j/123456789"),
        (ZOOM, "https://user:pass@zoom.us/j/123456789"),
        (ZOOM, "https://zoom.us:8443/j/123456789"),
        (ZOOM, "https://zoom.us/j/12345"),
        (ZOOM, "https://zoom.us/meeting/schedule"),
        (ZOOM, "https://meet.google.com/abc-defg-hij"),
        (ZOOM, "zoom.us/j/123456789"),
        (ZOOM, "javascript:alert(1)"),
        (MEET, "https://meet.google.com/abc-defg"),
        (MEET, "https://meet.google.com.example/abc-defg-hij"),
        (MEET, "https://meet.google.com/lookup/abc"),
        (MEET, "https://zoom.us/j/123456789"),
        (MEET, "https://[::1/abc-defg-hij"),
    ],
)
def test_other_links_are_refused(provider: MeetingProvider, raw: str) -> None:
    with pytest.raises(MeetingRuleError) as problem:
        parse_link(provider, raw)
    assert problem.value.problems[0][0] == "join_url"


def test_the_message_names_the_provider() -> None:
    with pytest.raises(MeetingRuleError, match="Paste a Google Meet meeting link"):
        parse_link(MEET, "https://example.com")
    with pytest.raises(MeetingRuleError, match="too long"):
        parse_link(ZOOM, "https://zoom.us/j/123456789?pwd=" + "a" * 500)
