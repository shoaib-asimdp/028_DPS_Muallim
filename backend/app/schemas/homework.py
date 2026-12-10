"""Homework schemas (MU-055). Parents and students get ``HomeworkPublic``; the Muallim's
``HomeworkMuallim`` adds who assigned it and the void fields."""

import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import BeforeValidator, Field, StringConstraints

from app.models import HomeworkStatus
from app.schemas.base import APIModel
from app.schemas.progress import Rating, Remarks, SubjectRef
from app.schemas.student import _blank_to_none

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Instructions = Remarks
OptionalTitle = Annotated[Title | None, BeforeValidator(_blank_to_none)]


class HomeworkCreate(APIModel):
    title: Title
    instructions: Instructions = None
    subject_id: uuid.UUID | None = None
    assigned_on: date | None = Field(default=None, description="Defaults to today")
    due_on: date


class HomeworkAssign(HomeworkCreate):
    """The same homework for several students; all are assigned together or none are."""

    student_ids: Annotated[list[uuid.UUID], Field(min_length=1, max_length=200)]


class HomeworkUpdate(APIModel):
    """Edit and/or review; only the fields sent change."""

    title: OptionalTitle = None
    instructions: Instructions = None
    subject_id: uuid.UUID | None = None
    assigned_on: date | None = None
    due_on: date | None = None
    status: HomeworkStatus | None = None
    reviewed_on: date | None = Field(default=None, description="Defaults to today on review")
    quality_rating: Rating | None = None
    review_remarks: Remarks = None


class HomeworkPublic(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID
    subject: SubjectRef | None
    title: str
    instructions: str | None
    assigned_on: date
    due_on: date
    status: HomeworkStatus
    reviewed_on: date | None
    quality_rating: int | None
    review_remarks: str | None
    created_at: datetime
    # When a linked parent marked it as seen (MU-065).
    seen_at: datetime | None


class HomeworkMuallim(HomeworkPublic):
    # The parent who marked it as seen (MU-065).
    seen_by_name: str | None
    recorded_by: uuid.UUID
    voided_at: datetime | None
    void_reason: str | None
    updated_at: datetime


class HomeworkDue(HomeworkMuallim):
    student_name: str


class HomeworkPage(APIModel):
    items: list[HomeworkMuallim] | list[HomeworkPublic]
    total: int
    limit: int
    offset: int


class HomeworkAssigned(APIModel):
    items: list[HomeworkMuallim]
