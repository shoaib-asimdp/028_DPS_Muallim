"""Standard error envelope and centralized exception handlers.

Every non-2xx response has the shape::

    {"error": {"code": str, "message": str, "details": [{"field": str, "issue": str}],
               "request_id": str | null}}

Handlers never include stack traces, SQL, submitted values or configuration.
"""

import logging
from collections.abc import Mapping, Sequence
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.request_id import REQUEST_ID_HEADER, get_request_id
from app.core.security_headers import header_dict

logger = logging.getLogger(__name__)

HTTP_STATUS_CODES: dict[int, tuple[str, str]] = {
    400: ("BAD_REQUEST", "The request could not be processed."),
    401: ("UNAUTHENTICATED", "Authentication is required."),
    403: ("FORBIDDEN", "You do not have permission to perform this action."),
    404: ("NOT_FOUND", "The requested resource was not found."),
    405: ("METHOD_NOT_ALLOWED", "This method is not allowed for the resource."),
    409: ("CONFLICT", "The request conflicts with the current state."),
    413: ("PAYLOAD_TOO_LARGE", "The request body is too large."),
    415: ("UNSUPPORTED_MEDIA_TYPE", "Unsupported content type."),
    422: ("VALIDATION_ERROR", "Request validation failed."),
    429: ("RATE_LIMITED", "Too many requests."),
    503: ("SERVICE_UNAVAILABLE", "The service is temporarily unavailable."),
}


class AppError(Exception):
    """Raise from services/routes to return a standard error response."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Sequence[dict[str, str]] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = list(details or [])
        self.headers = dict(headers or {})


def error_body(
    code: str,
    message: str,
    details: Sequence[dict[str, str]] | None = None,
    request_id: str | None = None,
) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": list(details or []),
            "request_id": request_id,
        }
    }


def error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    details: Sequence[dict[str, str]] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    request_id = get_request_id(request)
    response_headers = dict(headers or {})
    if request_id:
        response_headers[REQUEST_ID_HEADER] = request_id
    return JSONResponse(
        status_code=status_code,
        content=error_body(code, message, details, request_id),
        headers=response_headers,
    )


def _field_from_loc(loc: Sequence[int | str]) -> str:
    # Drop the location prefix ("body", "query", "path", "header") and join the rest.
    parts = [str(p) for p in loc[1:]] if len(loc) > 1 else [str(p) for p in loc]
    return ".".join(parts) or "request"


async def handle_app_error(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)  # noqa: S101 - registered only for AppError
    return error_response(
        request, exc.status_code, exc.code, exc.message, exc.details, headers=exc.headers
    )


async def handle_validation_error(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)  # noqa: S101
    # Only field paths and messages are returned; submitted values are never echoed back.
    details = [
        {"field": _field_from_loc(err.get("loc", ())), "issue": str(err.get("msg", "invalid"))}
        for err in exc.errors()
    ]
    code, message = HTTP_STATUS_CODES[422]
    return error_response(request, 422, code, message, details)


async def handle_http_exception(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)  # noqa: S101
    code, message = HTTP_STATUS_CODES.get(
        exc.status_code, ("HTTP_ERROR", "The request could not be completed.")
    )
    return error_response(request, exc.status_code, code, message, headers=exc.headers)


async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        "Unhandled error on %s %s (request_id=%s)",
        request.method,
        request.url.path,
        get_request_id(request),
        exc_info=exc,
    )
    # Unhandled errors are answered outside the middleware stack, so add its headers here.
    settings = getattr(request.app.state, "settings", None)
    hsts = bool(settings and settings.is_deployed)
    return error_response(
        request,
        500,
        "INTERNAL_ERROR",
        "An unexpected error occurred.",
        headers=header_dict(hsts=hsts),
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, handle_app_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
    app.add_exception_handler(StarletteHTTPException, handle_http_exception)
    app.add_exception_handler(Exception, handle_unexpected_error)
