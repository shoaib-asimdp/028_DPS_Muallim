"""Application factory.

Run locally:  uvicorn app.main:create_app --factory --reload --port 8010
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import RateLimiter
from app.core.request_id import REQUEST_ID_HEADER, RequestIdMiddleware
from app.core.security_headers import SecurityHeadersMiddleware
from app.db.session import build_engine, build_session_factory
from app.services import push

API_PREFIX = "/api/v1"

logger = logging.getLogger("app")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    if settings.jwt_secret_is_ephemeral:
        logger.warning(
            "JWT_SECRET is not set: using a random secret for this process (ENV=%s). "
            "Sign-ins stop working after a restart; set JWT_SECRET in .env.",
            settings.env,
        )
    engine = build_engine(settings.database_url, settings.db_connect_timeout_seconds)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        engine.dispose()

    docs = settings.docs_enabled
    app = FastAPI(
        title="Muallim API",
        version="0.1.0",
        lifespan=lifespan,
        openapi_url=f"{API_PREFIX}/openapi.json" if docs else None,
        docs_url=f"{API_PREFIX}/docs" if docs else None,
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = build_session_factory(engine)
    token = settings.expo_push_access_token
    push.configure(
        push.ExpoPushSender(
            app.state.session_factory,
            access_token=token.get_secret_value() if token else None,
        )
        if settings.push_enabled
        else None
    )
    app.state.login_limiter = RateLimiter(
        settings.login_attempts_per_address, settings.login_window_minutes * 60
    )

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type", REQUEST_ID_HEADER],
            expose_headers=[REQUEST_ID_HEADER],
        )
    app.add_middleware(RequestIdMiddleware)
    app.add_middleware(
        SecurityHeadersMiddleware,
        hsts=settings.is_deployed,
        docs_path=f"{API_PREFIX}/docs" if docs else None,
    )

    register_exception_handlers(app)
    app.include_router(api_router, prefix=API_PREFIX)
    return app
