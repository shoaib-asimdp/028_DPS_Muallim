import pytest
from pydantic import ValidationError

from app.schemas.user import MuallimCreate

VALID = {"full_name": "Ustadh Ahmad", "login_id": "ahmad", "password": "correct horse battery"}


@pytest.mark.parametrize(
    "login_id", ["abc", "Ahmad.K", "user_01", "+923001234567", "a-b", "x" * 64]
)
def test_login_id_accepts(login_id: str) -> None:
    assert MuallimCreate(**{**VALID, "login_id": login_id}).login_id == login_id


@pytest.mark.parametrize(
    "login_id", ["ab", "x" * 65, "has space", "ahmad@example.org", "ahmad!", "أحمد", ""]
)
def test_login_id_rejects(login_id: str) -> None:
    with pytest.raises(ValidationError):
        MuallimCreate(**{**VALID, "login_id": login_id})


def test_names_and_login_ids_are_trimmed_but_passwords_are_not() -> None:
    data = MuallimCreate(
        full_name="  Ustadh Ahmad ", login_id=" ahmad ", password="  pass word 12  "
    )
    assert data.full_name == "Ustadh Ahmad"
    assert data.login_id == "ahmad"
    assert data.password == "  pass word 12  "


@pytest.mark.parametrize("full_name", ["", "   ", "x" * 121])
def test_full_name_rejects(full_name: str) -> None:
    with pytest.raises(ValidationError):
        MuallimCreate(**{**VALID, "full_name": full_name})


def test_password_policy_applies_and_errors_do_not_echo_it() -> None:
    with pytest.raises(ValidationError) as info:
        MuallimCreate(**{**VALID, "password": "tooshort"})
    errors = info.value.errors(include_input=False)
    assert errors[0]["loc"] == ("password",)
    assert "tooshort" not in str(errors)


def test_password_hidden_from_repr() -> None:
    assert "correct horse" not in repr(MuallimCreate(**VALID))


def test_unknown_fields_rejected() -> None:
    with pytest.raises(ValidationError):
        MuallimCreate.model_validate({**VALID, "role": "muallim"})
