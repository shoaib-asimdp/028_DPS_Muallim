"""Parent-child links (MU-014). A link is what lets a parent see a child (PC1, PC6).

Works inside the caller's transaction and never commits.
"""

import uuid
from collections import defaultdict
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import GuardianRelation, ParentStudentLink, Student, User, UserRole
from app.services.accounts import AccountRuleError
from app.services.audit import record_audit


class LinkExistsError(Exception):
    """The parent is already linked to this child."""


class LinkNotFoundError(Exception):
    """No such link."""


@dataclass(frozen=True)
class ChildLink:
    student: Student
    relationship: GuardianRelation


@dataclass(frozen=True)
class ParentLink:
    parent: User
    relationship: GuardianRelation


def children_of(db: Session, parent_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[ChildLink]]:
    """Linked children per parent, sorted by name (one query for a whole page)."""
    found: dict[uuid.UUID, list[ChildLink]] = defaultdict(list)
    if not parent_ids:
        return found
    rows = db.execute(
        select(ParentStudentLink.parent_user_id, ParentStudentLink.relationship, Student)
        .join(Student, Student.id == ParentStudentLink.student_id)
        .where(ParentStudentLink.parent_user_id.in_(parent_ids))
        .order_by(func.lower(Student.full_name), Student.id)
    ).all()
    for parent_id, relationship, student in rows:
        found[parent_id].append(ChildLink(student=student, relationship=relationship))
    return found


def parents_of(db: Session, student: Student) -> list[ParentLink]:
    rows = db.execute(
        select(User, ParentStudentLink.relationship)
        .join(ParentStudentLink, ParentStudentLink.parent_user_id == User.id)
        .where(ParentStudentLink.student_id == student.id)
        .order_by(func.lower(User.full_name), User.id)
    ).all()
    return [ParentLink(parent=user, relationship=relationship) for user, relationship in rows]


def link_parent(
    db: Session,
    actor: User,
    student: Student,
    *,
    parent_id: uuid.UUID,
    relationship: GuardianRelation,
) -> ParentLink:
    parent = db.get(User, parent_id)
    if parent is None or parent.role is not UserRole.PARENT:
        raise AccountRuleError("parent_id", "Choose a parent account.")
    if not parent.is_active:
        raise AccountRuleError("parent_id", "This parent account is switched off.")
    if db.get(ParentStudentLink, (parent.id, student.id)) is not None:
        raise LinkExistsError
    db.add(
        ParentStudentLink(
            parent_user_id=parent.id, student_id=student.id, relationship=relationship
        )
    )
    record_audit(
        db,
        actor_user_id=actor.id,
        action="link",
        entity_type="student",
        entity_id=student.id,
        changes={"after": {"parent_user_id": str(parent.id), "relationship": relationship.value}},
    )
    db.flush()
    return ParentLink(parent=parent, relationship=relationship)


def unlink_parent(db: Session, actor: User, student: Student, *, parent_id: uuid.UUID) -> None:
    """Remove the link; the parent loses access to the child at once (PC6)."""
    link = db.get(ParentStudentLink, (parent_id, student.id))
    if link is None:
        raise LinkNotFoundError
    relationship = link.relationship
    db.delete(link)
    record_audit(
        db,
        actor_user_id=actor.id,
        action="unlink",
        entity_type="student",
        entity_id=student.id,
        changes={"before": {"parent_user_id": str(parent_id), "relationship": relationship.value}},
    )
    db.flush()
