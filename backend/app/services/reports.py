"""Progress reports (MU-060): figures for one student or the class over a period. Read-only.

Every figure comes from grouped queries over the period, for one or many students at once,
and leaves voided records out. Percentages are ``None`` when nothing counts.
"""

import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased

from app.models import (
    AttendanceRecord,
    AttendanceStatus,
    Homework,
    HomeworkStatus,
    LessonOutcome,
    LessonType,
    Mistake,
    MistakeSeverity,
    MistakeStatus,
    ProgressEntry,
    RevisionItem,
    RevisionStatus,
    Student,
    StudentStatus,
    Subject,
)
from app.services import attendance as attendance_service

MAX_DAYS = 366


class ReportRangeError(Exception):
    pass


def check_period(start: date, end: date) -> None:
    if end < start or (end - start).days > MAX_DAYS:
        raise ReportRangeError


def percent(part: int, whole: int) -> int | None:
    """``part`` of ``whole`` as a whole-number percentage; ``None`` when ``whole`` is 0."""
    return round(part * 100 / whole) if whole else None


def average(total: int, count: int) -> float | None:
    return round(total / count, 1) if count else None


@dataclass
class Tally:
    """Lessons in one group, with the sum and number of their ratings."""

    count: int = 0
    rating_sum: int = 0
    rated: int = 0

    def add(self, count: int, rating_sum: int, rated: int) -> None:
        self.count += count
        self.rating_sum += rating_sum
        self.rated += rated

    @property
    def average_rating(self) -> float | None:
        return average(self.rating_sum, self.rated)


@dataclass
class Lessons:
    total: Tally = field(default_factory=Tally)
    outcomes: dict[LessonOutcome, int] = field(
        default_factory=lambda: dict.fromkeys(LessonOutcome, 0)
    )
    by_type: dict[LessonType, Tally] = field(default_factory=lambda: defaultdict(Tally))
    by_subject: dict[uuid.UUID, Tally] = field(default_factory=lambda: defaultdict(Tally))


@dataclass
class HomeworkFigures:
    counts: dict[HomeworkStatus, int] = field(
        default_factory=lambda: dict.fromkeys(HomeworkStatus, 0)
    )

    @property
    def completion_rate(self) -> int | None:
        done = self.counts[HomeworkStatus.COMPLETED]
        return percent(done, done + self.counts[HomeworkStatus.INCOMPLETE])


@dataclass
class MistakeFigures:
    noticed: int = 0
    noticed_major: int = 0
    still_open: int = 0
    corrected: int = 0


@dataclass
class RevisionFigures:
    counts: dict[RevisionStatus, int] = field(
        default_factory=lambda: dict.fromkeys(RevisionStatus, 0)
    )
    moved: int = 0

    @property
    def completion_rate(self) -> int | None:
        done = self.counts[RevisionStatus.DONE]
        return percent(done, done + self.counts[RevisionStatus.MISSED])


@dataclass
class Figures:
    lessons: Lessons = field(default_factory=Lessons)
    homework: HomeworkFigures = field(default_factory=HomeworkFigures)
    mistakes: MistakeFigures = field(default_factory=MistakeFigures)
    attendance: dict[AttendanceStatus, int] = field(
        default_factory=lambda: dict.fromkeys(AttendanceStatus, 0)
    )
    revision: RevisionFigures = field(default_factory=RevisionFigures)

    @property
    def attendance_summary(self) -> attendance_service.Summary:
        return attendance_service.summarise(
            [status for status, number in self.attendance.items() for _ in range(number)]
        )


def figures(
    db: Session, student_ids: list[uuid.UUID], start: date, end: date
) -> dict[uuid.UUID, Figures]:
    """Each student's figures for ``start``..``end`` (inclusive)."""
    result = {student_id: Figures() for student_id in student_ids}
    if not student_ids:
        return result

    lessons = db.execute(
        select(
            ProgressEntry.student_id,
            ProgressEntry.subject_id,
            ProgressEntry.lesson_type,
            ProgressEntry.outcome,
            func.count(),
            func.coalesce(func.sum(ProgressEntry.quality_rating), 0),
            func.count(ProgressEntry.quality_rating),
        )
        .where(
            ProgressEntry.student_id.in_(student_ids),
            ProgressEntry.voided_at.is_(None),
            ProgressEntry.entry_date.between(start, end),
        )
        .group_by(
            ProgressEntry.student_id,
            ProgressEntry.subject_id,
            ProgressEntry.lesson_type,
            ProgressEntry.outcome,
        )
    ).all()
    for student_id, subject_id, lesson_type, outcome, count, rating_sum, rated in lessons:
        report = result[student_id].lessons
        for tally in (report.total, report.by_type[lesson_type], report.by_subject[subject_id]):
            tally.add(count, rating_sum, rated)
        report.outcomes[outcome] += count

    for student_id, status, count in db.execute(
        select(Homework.student_id, Homework.status, func.count())
        .where(
            Homework.student_id.in_(student_ids),
            Homework.voided_at.is_(None),
            Homework.due_on.between(start, end),
        )
        .group_by(Homework.student_id, Homework.status)
    ).all():
        result[student_id].homework.counts[status] = count

    live_mistakes = (Mistake.student_id.in_(student_ids), Mistake.voided_at.is_(None))
    for student_id, severity, mistake_state, count in db.execute(
        select(Mistake.student_id, Mistake.severity, Mistake.status, func.count())
        .where(*live_mistakes, Mistake.noticed_on.between(start, end))
        .group_by(Mistake.student_id, Mistake.severity, Mistake.status)
    ).all():
        mistakes = result[student_id].mistakes
        mistakes.noticed += count
        if severity is MistakeSeverity.MAJOR:
            mistakes.noticed_major += count
        if mistake_state is not MistakeStatus.CORRECTED:
            mistakes.still_open += count
    for student_id, count in db.execute(
        select(Mistake.student_id, func.count())
        .where(
            *live_mistakes,
            Mistake.status == MistakeStatus.CORRECTED,
            Mistake.corrected_on.between(start, end),
        )
        .group_by(Mistake.student_id)
    ).all():
        result[student_id].mistakes.corrected = count

    for student_id, mark, count in db.execute(
        select(AttendanceRecord.student_id, AttendanceRecord.status, func.count())
        .where(
            AttendanceRecord.student_id.in_(student_ids),
            AttendanceRecord.attendance_date.between(start, end),
        )
        .group_by(AttendanceRecord.student_id, AttendanceRecord.status)
    ).all():
        result[student_id].attendance[mark] = count

    # An item rescheduled to another day counts as "moved", not as missed or cancelled.
    replacement = aliased(RevisionItem)
    moved = replacement.id.is_not(None)
    for student_id, state, was_moved, count in db.execute(
        select(RevisionItem.student_id, RevisionItem.status, moved, func.count())
        .outerjoin(replacement, replacement.rescheduled_from_id == RevisionItem.id)
        .where(
            RevisionItem.student_id.in_(student_ids),
            RevisionItem.scheduled_for.between(start, end),
        )
        .group_by(RevisionItem.student_id, RevisionItem.status, moved)
    ).all():
        revision = result[student_id].revision
        if was_moved:
            revision.moved += count
        else:
            revision.counts[state] += count
    return result


def subjects(db: Session, report: Figures) -> dict[uuid.UUID, Subject]:
    ids = set(report.lessons.by_subject)
    return {
        subject.id: subject for subject in db.scalars(select(Subject).where(Subject.id.in_(ids)))
    }


def class_students(db: Session) -> list[Student]:
    """Students in the class report: active and paused, by name."""
    return list(
        db.scalars(
            select(Student)
            .where(Student.status != StudentStatus.LEFT)
            .order_by(func.lower(Student.full_name), Student.id)
        )
    )
