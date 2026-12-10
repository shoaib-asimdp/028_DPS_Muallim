"""Revision schemas (MU-057). Parents and students get ``RevisionPublic``; the Muallim's
``RevisionMuallim`` adds who scheduled it and ``updated_at``."""

import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import Field

from app.models import RevisionStatus
from app.schemas.base import APIModel
from app.schemas.progress import PortionIn, Rating, Remarks, SubjectRef

MAX_BATCH = 31


class RevisionIn(PortionIn):
    """One revision: the portion is required (the lesson rules)."""

    scheduled_for: date
    subject_id: uuid.UUID | None = None


class RevisionSchedule(APIModel):
    """One or several revisions for one student; all are scheduled together or none are."""

    items: Annotated[list[RevisionIn], Field(min_length=1, max_length=MAX_BATCH)]


class RevisionUpdate(PortionIn):
    """Only the fields sent change. The date, subject and portion can change while pending;
    a result (done, missed, cancelled) never goes back to pending."""

    scheduled_for: date | None = None
    subject_id: uuid.UUID | None = None
    status: RevisionStatus | None = None
    completed_on: date | None = Field(default=None, description="Defaults to today when done")
    quality_rating: Rating | None = None
    remarks: Remarks = None


class RevisionReschedule(APIModel):
    scheduled_for: date
    mark_as: Literal["missed", "cancelled"] | None = Field(
        default=None,
        description="For a pending item; defaults to missed once its day has come, "
        "otherwise cancelled",
    )
    remarks: Remarks = None


class RevisionLink(APIModel):
    id: uuid.UUID
    scheduled_for: date


class RevisionPublic(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID
    subject: SubjectRef | None
    surah_from: int | None
    ayah_from: int | None
    surah_to: int | None
    ayah_to: int | None
    page_from: int | None
    page_to: int | None
    book_lesson: int | None
    portion_text: str | None
    scheduled_for: date
    status: RevisionStatus
    completed_on: date | None
    quality_rating: int | None
    remarks: str | None
    rescheduled_from: RevisionLink | None
    rescheduled_to: RevisionLink | None
    created_at: datetime


class RevisionMuallim(RevisionPublic):
    recorded_by: uuid.UUID
    updated_at: datetime


class RevisionDue(RevisionMuallim):
    student_name: str


class RevisionPage(APIModel):
    items: list[RevisionMuallim] | list[RevisionPublic]
    total: int
    limit: int
    offset: int


class RevisionScheduled(APIModel):
    items: list[RevisionMuallim]
