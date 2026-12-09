"""SQLAlchemy models. Import every model module here so Alembic autogenerate sees it.

No product tables exist yet: each table is added by the user story that needs it
(e.g. ``users`` in MU-004), following docs/DATABASE-DESIGN.md.
"""

from app.db.base import Base

__all__ = ["Base"]
