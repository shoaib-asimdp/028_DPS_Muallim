"""Password policy and bcrypt hashing (docs/ROLE-PERMISSIONS.md §2).

Passwords are normalised to Unicode NFKC before measuring and hashing, so the same
password typed on different keyboards or devices always produces the same bytes.
bcrypt only reads the first 72 bytes, so longer passwords are rejected instead of being
silently truncated. The bcrypt library is used directly (passlib is unmaintained).
"""

import secrets
import unicodedata

import bcrypt

MIN_PASSWORD_BYTES = 10
MAX_PASSWORD_BYTES = 72


class PasswordPolicyError(ValueError):
    """The password does not meet the policy. The message never contains the password."""


def _encode(password: str) -> bytes:
    return unicodedata.normalize("NFKC", password).encode("utf-8")


def validate_password(password: str) -> None:
    """Raise PasswordPolicyError unless the password is 10-72 bytes and not blank."""
    encoded = _encode(password)
    if not password.strip():
        raise PasswordPolicyError("Password must not be blank.")
    if len(encoded) < MIN_PASSWORD_BYTES:
        raise PasswordPolicyError(f"Password must be at least {MIN_PASSWORD_BYTES} characters.")
    if len(encoded) > MAX_PASSWORD_BYTES:
        raise PasswordPolicyError(
            f"Password must be at most {MAX_PASSWORD_BYTES} bytes "
            "(fewer characters if it uses non-English letters)."
        )


def hash_password(password: str, rounds: int) -> str:
    """Validate and hash a password. Returns the bcrypt hash as text."""
    validate_password(password)
    return bcrypt.hashpw(_encode(password), bcrypt.gensalt(rounds=rounds)).decode("ascii")


def verify_password(password: str, password_hash: str) -> bool:
    """True if the password matches the hash. Never raises for wrong or oversized input."""
    encoded = _encode(password)
    if len(encoded) > MAX_PASSWORD_BYTES:
        return False
    try:
        return bcrypt.checkpw(encoded, password_hash.encode("ascii"))
    except ValueError:  # malformed hash
        return False


# No 0/o, 1/l/i: easy to read aloud or copy from a screen.
_TEMPORARY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def generate_temporary_password(groups: int = 3, group_size: int = 4) -> str:
    """A random password like ``k7mp-x3qa-9fhd`` (about 59 bits) for the Muallim to pass on.

    The user must replace it at first sign-in (``must_change_password``), so it is
    shown once and only its hash is stored.
    """
    password = "-".join(
        "".join(secrets.choice(_TEMPORARY_ALPHABET) for _ in range(group_size))
        for _ in range(groups)
    )
    validate_password(password)
    return password
