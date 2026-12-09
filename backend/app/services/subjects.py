"""Subjects the Muallim teaches, and the Qur'an surah reference list. Never commits."""

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import QuranSurah, Subject, SubjectKind, User
from app.services.audit import record_audit


class SubjectNotFoundError(Exception):
    pass


class DuplicateSubjectError(Exception):
    """Another subject already has this name (names are unique ignoring case)."""


def list_subjects(db: Session, *, include_inactive: bool = False) -> list[Subject]:
    query = select(Subject).order_by(Subject.sort_order, func.lower(Subject.name))
    if not include_inactive:
        query = query.where(Subject.is_active.is_(True))
    return list(db.scalars(query))


def _name_taken(db: Session, name: str, *, exclude: uuid.UUID | None = None) -> bool:
    query = select(Subject.id).where(func.lower(Subject.name) == name.lower())
    if exclude is not None:
        query = query.where(Subject.id != exclude)
    return db.scalar(query) is not None


def _values(subject: Subject) -> dict[str, Any]:
    return {
        "name": subject.name,
        "kind": subject.kind.value,
        "sort_order": subject.sort_order,
        "is_active": subject.is_active,
    }


def create_subject(
    db: Session, actor: User, *, name: str, kind: SubjectKind, sort_order: int | None
) -> Subject:
    if _name_taken(db, name):
        raise DuplicateSubjectError
    if sort_order is None:
        sort_order = (db.scalar(select(func.max(Subject.sort_order))) or 0) + 1
    subject = Subject(name=name, kind=kind, sort_order=sort_order, is_active=True)
    db.add(subject)
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="subject",
        entity_id=subject.id,
        changes={"after": _values(subject)},
    )
    db.flush()
    return subject


def get_subject(db: Session, subject_id: uuid.UUID) -> Subject:
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise SubjectNotFoundError
    return subject


def update_subject(db: Session, actor: User, subject: Subject, changes: dict[str, Any]) -> Subject:
    before = _values(subject)
    if changes.get("name") is not None and _name_taken(db, changes["name"], exclude=subject.id):
        raise DuplicateSubjectError
    for field in ("name", "kind", "sort_order", "is_active"):
        if changes.get(field) is not None:
            setattr(subject, field, changes[field])
    after = _values(subject)
    if after != before:
        changed = sorted(key for key in after if after[key] != before[key])
        record_audit(
            db,
            actor_user_id=actor.id,
            action="update",
            entity_type="subject",
            entity_id=subject.id,
            changes={
                "before": {key: before[key] for key in changed},
                "after": {key: after[key] for key in changed},
            },
        )
    db.flush()
    return subject


def list_surahs(db: Session) -> list[QuranSurah]:
    return list(db.scalars(select(QuranSurah).order_by(QuranSurah.id)))
