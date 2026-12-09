import logging

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


def database_is_available(db: Session) -> bool:
    """Run a trivial query. Failures are logged server-side, never returned to clients."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logger.warning("Health check: database unavailable", exc_info=True)
        return False
    return True
