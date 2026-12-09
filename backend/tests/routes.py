"""List an app's API routes, including those inside included routers.

FastAPI 0.166 keeps an included router as one lazy entry in ``app.routes`` (its
``original_router`` holds the real routes), so ``app.routes`` alone is not enough.
Paths are relative to the include prefix (``/api/v1``).
"""

from collections.abc import Iterator, Sequence

from fastapi import FastAPI
from fastapi.routing import APIRoute
from starlette.routing import BaseRoute


def _walk(routes: Sequence[BaseRoute]) -> Iterator[APIRoute]:
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        nested = getattr(route, "original_router", None)
        if nested is not None:
            yield from _walk(nested.routes)


def api_routes(app: FastAPI) -> list[tuple[str, frozenset[str]]]:
    """(path, methods) for every API route of the app."""
    return [(route.path, frozenset(route.methods or ())) for route in _walk(app.routes)]


def all_api_routes(app: FastAPI) -> list[APIRoute]:
    """Every APIRoute object of the app, including those inside included routers."""
    return list(_walk(app.routes))
