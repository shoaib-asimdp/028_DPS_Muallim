from app.core.errors import AppError, _field_from_loc, error_body


def test_error_body_has_standard_shape() -> None:
    body = error_body(
        "CONFLICT", "Already exists.", [{"field": "login_id", "issue": "taken"}], "r1"
    )
    assert body == {
        "error": {
            "code": "CONFLICT",
            "message": "Already exists.",
            "details": [{"field": "login_id", "issue": "taken"}],
            "request_id": "r1",
        }
    }


def test_error_body_defaults_to_empty_details() -> None:
    assert error_body("NOT_FOUND", "Missing.")["error"]["details"] == []


def test_app_error_keeps_attributes() -> None:
    err = AppError(409, "CONFLICT", "Duplicate.", [{"field": "x", "issue": "dup"}])
    assert (err.status_code, err.code, err.message) == (409, "CONFLICT", "Duplicate.")
    assert err.details == [{"field": "x", "issue": "dup"}]


def test_field_from_validation_location() -> None:
    assert _field_from_loc(("body", "due_on")) == "due_on"
    assert _field_from_loc(("body", "items", 2, "status")) == "items.2.status"
    assert _field_from_loc(("query", "limit")) == "limit"
    assert _field_from_loc(("body",)) == "body"
    assert _field_from_loc(()) == "request"
