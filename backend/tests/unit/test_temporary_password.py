"""MU-052: generated temporary passwords meet the policy and are not predictable."""

import re

from app.core.passwords import generate_temporary_password, validate_password


def test_temporary_passwords_meet_the_policy_and_are_easy_to_read() -> None:
    for _ in range(200):
        password = generate_temporary_password()
        validate_password(password)
        assert re.fullmatch(r"[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}", password)
        assert not set(password) & set("01ilo")  # no look-alike characters


def test_temporary_passwords_differ() -> None:
    assert len({generate_temporary_password() for _ in range(500)}) == 500
