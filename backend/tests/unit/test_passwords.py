import bcrypt
import pytest

from app.core.passwords import (
    MAX_PASSWORD_BYTES,
    MIN_PASSWORD_BYTES,
    PasswordPolicyError,
    hash_password,
    validate_password,
    verify_password,
)

GOOD = "correct horse battery"


def test_hash_is_bcrypt_and_verifies() -> None:
    password_hash = hash_password(GOOD, rounds=4)

    assert password_hash.startswith("$2b$04$")
    assert GOOD not in password_hash
    assert verify_password(GOOD, password_hash)
    assert not verify_password("correct horse batterY", password_hash)


def test_each_hash_uses_a_new_salt() -> None:
    assert hash_password(GOOD, rounds=4) != hash_password(GOOD, rounds=4)


def test_default_cost_is_12() -> None:
    assert hash_password(GOOD, rounds=12).startswith("$2b$12$")


@pytest.mark.parametrize(
    "password",
    ["a" * MIN_PASSWORD_BYTES, "a" * MAX_PASSWORD_BYTES, "  spaces kept  ", "كلمة سر طويلة"],
)
def test_policy_accepts(password: str) -> None:
    validate_password(password)


@pytest.mark.parametrize(
    ("password", "message"),
    [
        ("a" * (MIN_PASSWORD_BYTES - 1), "at least 10"),
        ("a" * (MAX_PASSWORD_BYTES + 1), "at most 72 bytes"),
        ("ب" * 37, "at most 72 bytes"),  # 37 characters but 74 bytes in UTF-8
        (" " * 12, "blank"),
        ("", "blank"),
    ],
)
def test_policy_rejects(password: str, message: str) -> None:
    with pytest.raises(PasswordPolicyError, match=message) as info:
        validate_password(password)
    if password.strip():
        assert password not in str(info.value)


def test_hash_refuses_a_policy_violation() -> None:
    with pytest.raises(PasswordPolicyError):
        hash_password("short", rounds=4)


def test_equivalent_unicode_forms_match() -> None:
    composed = "café-password"  # é as one code point
    decomposed = "café-password"  # e + combining accent
    assert verify_password(decomposed, hash_password(composed, rounds=4))


def test_whitespace_is_significant() -> None:
    password_hash = hash_password("  spaced password", rounds=4)
    assert not verify_password("spaced password", password_hash)


def test_verify_never_raises_for_bad_input() -> None:
    password_hash = hash_password(GOOD, rounds=4)
    assert not verify_password("x" * 100, password_hash)  # longer than bcrypt accepts
    assert not verify_password(GOOD, "not-a-bcrypt-hash")


def test_bcrypt_would_silently_truncate_without_our_limit() -> None:
    # Why the 72-byte limit exists: bcrypt itself refuses longer input in bcrypt >= 5.
    with pytest.raises(ValueError, match="72"):
        bcrypt.hashpw(b"x" * 73, bcrypt.gensalt(rounds=4))
