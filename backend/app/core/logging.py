"""Logging setup. Request bodies, tokens and passwords are never logged.

Uvicorn's access log would print each request's full URL, and query strings can carry
personal data (a student's name typed into search). The access log keeps the path only.
"""

import logging
import logging.config

ACCESS_LOGGER = "uvicorn.access"


class StripQueryString(logging.Filter):
    """Drop the query string from uvicorn access-log lines (the path is kept)."""

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        # uvicorn: (client_addr, method, full_path, http_version, status_code)
        if isinstance(args, tuple) and len(args) == 5 and isinstance(args[2], str):
            record.args = (args[0], args[1], args[2].split("?", 1)[0], args[3], args[4])
        return True


def configure_logging(level: str) -> None:
    logging.config.dictConfig(
        {
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "default": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"},
            },
            "handlers": {
                "console": {"class": "logging.StreamHandler", "formatter": "default"},
            },
            "loggers": {
                "app": {"handlers": ["console"], "level": level, "propagate": False},
            },
        }
    )
    access = logging.getLogger(ACCESS_LOGGER)
    if not any(isinstance(item, StripQueryString) for item in access.filters):
        access.addFilter(StripQueryString())
