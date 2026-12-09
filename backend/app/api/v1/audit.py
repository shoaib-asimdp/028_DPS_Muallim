"""Read the audit trail (MU-053, MU-022). Muallim only; there is no write path."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.api.deps import DbSession, MuallimDep
from app.models import AuditLog, User
from app.schemas.progress import AuditEntry
from app.schemas.student import Limit

router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("", response_model=list[AuditEntry])
def list_audit_logs(
    user: MuallimDep,
    db: DbSession,
    entity_type: Annotated[str | None, Query(max_length=40)] = None,
    entity_id: uuid.UUID | None = None,
    limit: Annotated[Limit, Query()] = 50,
) -> list[AuditEntry]:
    """Newest first, for example the history of one lesson entry."""
    query = select(AuditLog, User.full_name).outerjoin(User, User.id == AuditLog.actor_user_id)
    if entity_type:
        query = query.where(AuditLog.entity_type == entity_type)
    if entity_id:
        query = query.where(AuditLog.entity_id == entity_id)
    rows = db.execute(query.order_by(AuditLog.id.desc()).limit(limit)).all()
    return [
        AuditEntry(
            id=row.id,
            action=row.action,
            actor_name=name,
            created_at=row.created_at,
            changes=row.changes,
        )
        for row, name in rows
    ]
