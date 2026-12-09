"""``attendance_records`` (DATABASE-DESIGN §3.12): one record per student per day.

Decided 2026-12-09: one class session per day, enforced by a unique constraint (D9).
Records are changed, never deleted; every change is audited.
"""

import enum
import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import _pg_enum


class AttendanceStatus(enum.StrEnum):
    PRESENT = "present"
    ABSENT = "absent"
    LATE = "late"
    EXCUSED = "excused"


attendance_status_enum = _pg_enum(AttendanceStatus, "attendance_status")


class AttendanceRecord(TimestampMixin, Base):
    __tablename__ = "attendance_records"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    attendance_date: Mapped[date] = mapped_column(Date)
    status: Mapped[AttendanceStatus] = mapped_column(attendance_status_enum)
    remarks: Mapped[str | None] = mapped_column(String(300))
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    __table_args__ = (
        UniqueConstraint("student_id", "attendance_date"),  # one session per day (D9)
        Index("ix_attendance_records_attendance_date", "attendance_date"),
    )

    def __repr__(self) -> str:
        return f"AttendanceRecord(id={self.id}, student_id={self.student_id})"
