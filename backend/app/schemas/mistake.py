"""Mistake and correction schemas (MU-056). Parents and students get ``MistakePublic``;
the Muallim's ``MistakeMuallim`` adds who recorded it, the lesson link and void fields."""

import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import StringConstraints

from app.models import CorrectionResult, MistakeCategory, MistakeSeverity, MistakeStatus
from app.schemas.base import APIModel
from app.schemas.progress import PortionIn, Remarks, SubjectRef

Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]


class MistakeCreate(PortionIn):
    """The location (portion fields) is optional."""

    category: MistakeCategory
    severity: MistakeSeverity
    description: Description
    noticed_on: date | None = None  # defaults to today
    subject_id: uuid.UUID | None = None
    progress_entry_id: uuid.UUID | None = None


class MistakeUpdate(PortionIn):
    """Only the fields sent change; the status changes only through correction checks."""

    category: MistakeCategory | None = None
    severity: MistakeSeverity | None = None
    description: Description | None = None
    noticed_on: date | None = None
    subject_id: uuid.UUID | None = None
    progress_entry_id: uuid.UUID | None = None


class CorrectionCreate(APIModel):
    checked_on: date | None = None  # defaults to today
    result: CorrectionResult
    remarks: Remarks = None


class CorrectionPublic(APIModel):
    id: uuid.UUID
    checked_on: date
    result: CorrectionResult
    remarks: str | None
    created_at: datetime


class MistakePublic(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID
    subject: SubjectRef | None
    noticed_on: date
    category: MistakeCategory
    severity: MistakeSeverity
    surah_from: int | None
    ayah_from: int | None
    surah_to: int | None
    ayah_to: int | None
    page_from: int | None
    page_to: int | None
    book_lesson: int | None
    portion_text: str | None
    description: str
    status: MistakeStatus
    corrected_on: date | None
    created_at: datetime
    corrections: list[CorrectionPublic] | None = None  # in the detail, newest first


class MistakeMuallim(MistakePublic):
    progress_entry_id: uuid.UUID | None
    recorded_by: uuid.UUID
    voided_at: datetime | None
    void_reason: str | None
    updated_at: datetime


class MistakePage(APIModel):
    items: list[MistakeMuallim] | list[MistakePublic]
    total: int
    limit: int
    offset: int
