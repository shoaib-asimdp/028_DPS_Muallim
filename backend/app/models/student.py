"""``students`` and ``parent_student_links`` (DATABASE-DESIGN §3.2, §3.3).

Students are archived (``status = left``), never deleted, so their history stays intact.
The link table arrives here because student access is scoped through it; the routes
that create links come with MU-014.
"""

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, Enum, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin


class StudentStatus(enum.StrEnum):
    ACTIVE = "active"
    PAUSED = "paused"
    LEFT = "left"


class GuardianRelation(enum.StrEnum):
    FATHER = "father"
    MOTHER = "mother"
    GUARDIAN = "guardian"
    OTHER = "other"


student_status_enum = Enum(
    StudentStatus,
    name="student_status",
    values_callable=lambda values: [value.value for value in values],
    validate_strings=True,
)
guardian_relation_enum = Enum(
    GuardianRelation,
    name="guardian_relation",
    values_callable=lambda values: [value.value for value in values],
    validate_strings=True,
)


class Student(TimestampMixin, Base):
    __tablename__ = "students"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # The student's own login, if any (MU-015). One login per student (BR3).
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), unique=True
    )
    full_name: Mapped[str] = mapped_column(String(120))
    enrolled_on: Mapped[date] = mapped_column(Date)
    status: Mapped[StudentStatus] = mapped_column(
        student_status_enum, server_default=StudentStatus.ACTIVE.value
    )
    left_on: Mapped[date | None] = mapped_column(Date)
    # Private to the Muallim: never in parent or student responses.
    muallim_notes: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        Index("ix_students_status", "status"),
        CheckConstraint("status <> 'left' OR left_on IS NOT NULL", name="left_requires_left_on"),
        CheckConstraint("left_on IS NULL OR left_on >= enrolled_on", name="left_after_enrolled"),
        CheckConstraint("length(btrim(full_name)) > 0", name="full_name_not_blank"),
    )

    def __repr__(self) -> str:  # no names or notes in logs
        return f"Student(id={self.id}, status={self.status.value})"


class ParentStudentLink(Base):
    __tablename__ = "parent_student_links"

    parent_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="RESTRICT"), primary_key=True, index=True
    )
    relationship: Mapped[GuardianRelation] = mapped_column(guardian_relation_enum)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
