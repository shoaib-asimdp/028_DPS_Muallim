"""Mistakes and correction checks (MU-056). Never commits.

A mistake is fetched by its id **and** the student's id (PC3). Its ``status`` follows the
latest correction check by date (then by when it was recorded), set in the same flush as
the check (V8). Checks are append-only.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models import (
    CorrectionResult,
    Mistake,
    MistakeCategory,
    MistakeCorrection,
    MistakeSeverity,
    MistakeStatus,
    ProgressEntry,
    Student,
    StudentStatus,
    Subject,
    User,
    UserRole,
)
from app.schemas.progress import PORTION_FIELDS
from app.services import notifications
from app.services import progress as progress_service
from app.services.audit import record_audit
from app.services.progress import changed_values

STATUS_FOR: dict[CorrectionResult, MistakeStatus] = {
    CorrectionResult.NOT_CORRECTED: MistakeStatus.OPEN,
    CorrectionResult.IMPROVING: MistakeStatus.IMPROVING,
    CorrectionResult.CORRECTED: MistakeStatus.CORRECTED,
}
EDITABLE = ("category", "severity", "description", "noticed_on", "subject_id", "progress_entry_id")


class MistakeNotFoundError(Exception):
    pass


class MistakeRuleError(Exception):
    """``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class AlreadyVoidedError(Exception):
    pass


@dataclass(frozen=True)
class MistakePageResult:
    items: list[Mistake]
    total: int


def today() -> date:
    return datetime.now(UTC).date()


def _not_future(day: date, field: str, what: str) -> list[tuple[str, str]]:
    # One day of slack: the Muallim's local date can be ahead of UTC.
    if day > today() + timedelta(days=1):
        return [(field, f"The {what} cannot be in the future.")]
    return []


def status_after(checks: list[MistakeCorrection]) -> tuple[MistakeStatus, date | None]:
    """The status the latest check (by date, then entry order) gives; open with none."""
    if not checks:
        return MistakeStatus.OPEN, None
    latest = max(checks, key=lambda check: (check.checked_on, check.created_at))
    status = STATUS_FOR[latest.result]
    return status, latest.checked_on if status is MistakeStatus.CORRECTED else None


def _check_links(
    db: Session, student: Student, data: dict[str, Any], current: Mistake | None = None
) -> list[tuple[str, str]]:
    problems: list[tuple[str, str]] = []
    subject_id = data.get("subject_id")
    if subject_id and (current is None or subject_id != current.subject_id):
        subject = db.get(Subject, subject_id)
        if subject is None or not subject.is_active:
            problems.append(("subject_id", "Choose an active subject."))
    entry_id = data.get("progress_entry_id")
    if entry_id and (current is None or entry_id != current.progress_entry_id):
        entry = db.get(ProgressEntry, entry_id)
        if entry is None or entry.student_id != student.id or entry.voided_at is not None:
            problems.append(("progress_entry_id", "Choose a lesson of this student."))
    return problems


def _location(db: Session, portion: dict[str, Any]) -> tuple[dict[str, Any], list[tuple[str, str]]]:
    try:
        return progress_service.check_portion(db, portion, required=False), []
    except progress_service.ProgressRuleError as problem:
        return portion, problem.problems


def _audit_values(item: Mistake) -> dict[str, Any]:
    values: dict[str, Any] = {field: getattr(item, field) for field in PORTION_FIELDS}
    values.update(
        category=item.category.value,
        severity=item.severity.value,
        description=item.description,
        noticed_on=item.noticed_on.isoformat(),
        subject_id=str(item.subject_id) if item.subject_id else None,
        progress_entry_id=str(item.progress_entry_id) if item.progress_entry_id else None,
    )
    return values


def _audit(db: Session, actor: User, item: Mistake, action: str, changes: dict[str, Any]) -> None:
    record_audit(
        db,
        actor_user_id=actor.id,
        action=action,
        entity_type="mistake",
        entity_id=item.id,
        changes=changes,
    )


def record(db: Session, actor: User, student: Student, data: dict[str, Any]) -> Mistake:
    problems: list[tuple[str, str]] = []
    if student.status is StudentStatus.LEFT:
        problems.append(("student", f"{student.full_name} is archived."))
    noticed_on = data.get("noticed_on") or today()
    problems += _not_future(noticed_on, "noticed_on", "date noticed")
    problems += _check_links(db, student, data)
    portion, portion_problems = _location(db, data)
    problems += portion_problems
    if problems:
        raise MistakeRuleError(problems)
    item = Mistake(
        student_id=student.id,
        subject_id=data.get("subject_id"),
        progress_entry_id=data.get("progress_entry_id"),
        noticed_on=noticed_on,
        category=data["category"],
        severity=data["severity"],
        description=data["description"],
        status=MistakeStatus.OPEN,
        recorded_by=actor.id,
        **{field: portion[field] for field in PORTION_FIELDS},
    )
    db.add(item)
    db.flush()
    _audit(db, actor, item, "create", {"after": _audit_values(item)})
    notifications.mistake_recorded(db, student, item)
    db.flush()
    db.refresh(item)
    return item


def _visible(query: Select[Any], user: User, *, include_voided: bool) -> Select[Any]:
    if user.role is UserRole.MUALLIM and include_voided:
        return query
    return query.where(Mistake.voided_at.is_(None))


def get_mistake(db: Session, user: User, student: Student, mistake_id: uuid.UUID) -> Mistake:
    """By mistake id AND student id (PC3). Voided mistakes: Muallim only."""
    item: Mistake | None = db.scalar(
        _visible(
            select(Mistake).where(Mistake.id == mistake_id, Mistake.student_id == student.id),
            user,
            include_voided=user.role is UserRole.MUALLIM,
        )
    )
    if item is None:
        raise MistakeNotFoundError
    return item


def corrections(db: Session, item: Mistake) -> list[MistakeCorrection]:
    """The check history, newest first."""
    return list(
        db.scalars(
            select(MistakeCorrection)
            .where(MistakeCorrection.mistake_id == item.id)
            .order_by(MistakeCorrection.checked_on.desc(), MistakeCorrection.created_at.desc())
        )
    )


def list_mistakes(
    db: Session,
    user: User,
    student: Student,
    *,
    statuses: list[MistakeStatus] | None = None,
    category: MistakeCategory | None = None,
    severity: MistakeSeverity | None = None,
    include_voided: bool = False,
    limit: int = 20,
    offset: int = 0,
) -> MistakePageResult:
    """The student's mistakes, most recently noticed first."""
    query = _visible(
        select(Mistake).where(Mistake.student_id == student.id),
        user,
        include_voided=include_voided,
    )
    if statuses:
        query = query.where(Mistake.status.in_(statuses))
    if category:
        query = query.where(Mistake.category == category)
    if severity:
        query = query.where(Mistake.severity == severity)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Mistake.noticed_on.desc(), Mistake.created_at.desc(), Mistake.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return MistakePageResult(items=list(items), total=total)


def update(
    db: Session, actor: User, student: Student, item: Mistake, changes: dict[str, Any]
) -> Mistake:
    """Edit what, where and how serious (audited). Never the status."""
    if item.voided_at is not None:
        raise MistakeRuleError([("mistake", "A voided mistake cannot be changed.")])
    problems: list[tuple[str, str]] = []
    for required in ("category", "severity", "description", "noticed_on"):
        if required in changes and changes[required] is None:
            problems.append((required, "This field cannot be empty."))
    if changes.get("noticed_on") is not None:
        problems += _not_future(changes["noticed_on"], "noticed_on", "date noticed")
        first_check = db.scalar(
            select(func.min(MistakeCorrection.checked_on)).where(
                MistakeCorrection.mistake_id == item.id
            )
        )
        if first_check is not None and changes["noticed_on"] > first_check:
            problems.append(("noticed_on", "It was checked before that date."))
    problems += _check_links(db, student, changes, item)
    portion: dict[str, Any] | None = None
    if any(field in changes for field in PORTION_FIELDS):
        merged = {field: getattr(item, field) for field in PORTION_FIELDS}
        merged.update({k: v for k, v in changes.items() if k in PORTION_FIELDS})
        if "surah_from" in changes and "surah_to" not in changes:
            merged["surah_to"] = None
        portion, portion_problems = _location(db, merged)
        problems += portion_problems
    if problems:
        raise MistakeRuleError(problems)
    before = _audit_values(item)
    for field in EDITABLE:
        if field in changes:
            setattr(item, field, changes[field])
    for field, value in (portion or {}).items():
        setattr(item, field, value)
    diff = changed_values(before, _audit_values(item))
    if diff:
        _audit(db, actor, item, "update", diff)
    db.flush()
    db.refresh(item)
    return item


def add_check(db: Session, actor: User, item: Mistake, data: dict[str, Any]) -> MistakeCorrection:
    """Append a check and set the mistake's status from the latest check, together (V8)."""
    if item.voided_at is not None:
        raise MistakeRuleError([("mistake", "A voided mistake cannot be checked.")])
    checked_on = data.get("checked_on") or today()
    problems = _not_future(checked_on, "checked_on", "check date")
    if checked_on < item.noticed_on:
        problems.append(("checked_on", "The check cannot be before the mistake was noticed."))
    if problems:
        raise MistakeRuleError(problems)
    check = MistakeCorrection(
        mistake_id=item.id,
        checked_on=checked_on,
        result=data["result"],
        remarks=data.get("remarks"),
        recorded_by=actor.id,
    )
    db.add(check)
    db.flush()
    before = {"status": item.status.value, "corrected_on": item.corrected_on}
    status, corrected_on = status_after(corrections(db, item))
    item.status = status
    item.corrected_on = corrected_on
    record_audit(
        db,
        actor_user_id=actor.id,
        action="check",
        entity_type="mistake",
        entity_id=item.id,
        changes={
            "before": {k: v.isoformat() if isinstance(v, date) else v for k, v in before.items()},
            "after": {
                "result": check.result.value,
                "checked_on": checked_on.isoformat(),
                "status": status.value,
            },
        },
    )
    if status is MistakeStatus.CORRECTED and before["status"] != MistakeStatus.CORRECTED.value:
        student = db.get(Student, item.student_id)
        if student is not None:
            notifications.mistake_corrected(db, student, item)
    db.flush()
    db.refresh(item)
    return check


def void(db: Session, actor: User, item: Mistake, *, reason: str) -> Mistake:
    if item.voided_at is not None:
        raise AlreadyVoidedError
    item.voided_at = datetime.now(UTC)
    item.void_reason = reason
    _audit(db, actor, item, "void", {"after": {"void_reason": reason}})
    notifications.withdraw(db, "mistake", item.id)
    db.flush()
    db.refresh(item)
    return item
