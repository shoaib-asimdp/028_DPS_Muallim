"""Progress entry schemas (MU-053). Parents and students get ``ProgressPublic``; only the
Muallim's ``ProgressMuallim`` carries who recorded it and the void fields."""

import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BeforeValidator, Field, StringConstraints

from app.models import LessonOutcome, LessonType, SubjectKind
from app.models.progress import BOOK_PAGE_LIMIT, MUSHAF_PAGES
from app.schemas.base import APIModel
from app.schemas.student import _blank_to_none

Surah = Annotated[int, Field(ge=1, le=114)]
Ayah = Annotated[int, Field(ge=1, le=286)]  # Al-Baqarah, the longest surah, has 286
Page = Annotated[int, Field(ge=1, le=MUSHAF_PAGES)]
# A lesson's page: the Quran's (1-604) or, with a book, the book's (MU-070).
LessonPage = Annotated[int, Field(ge=1, le=BOOK_PAGE_LIMIT)]
BookLesson = Annotated[int, Field(ge=1, le=999)]
Rating = Annotated[int, Field(ge=1, le=5)]
PortionText = Annotated[
    Annotated[str, StringConstraints(max_length=300)] | None, BeforeValidator(_blank_to_none)
]
Remarks = Annotated[
    Annotated[str, StringConstraints(max_length=2000)] | None, BeforeValidator(_blank_to_none)
]

PORTION_FIELDS = (
    "surah_from",
    "ayah_from",
    "surah_to",
    "ayah_to",
    "page_from",
    "page_to",
    "book_lesson",
    "portion_text",
)


class PortionIn(APIModel):
    """At least one of: an ayah range, a page range, a textbook lesson, or text."""

    surah_from: Surah | None = None
    ayah_from: Ayah | None = None
    surah_to: Surah | None = None
    ayah_to: Ayah | None = None
    page_from: Page | None = None
    page_to: Page | None = None
    book_lesson: BookLesson | None = None
    portion_text: PortionText = None


class ProgressCreate(PortionIn):
    page_from: LessonPage | None = None
    page_to: LessonPage | None = None
    # The book the pages are in (MU-070); without one, pages are the Quran's.
    book_id: uuid.UUID | None = None
    subject_id: uuid.UUID
    entry_date: date
    lesson_type: LessonType
    outcome: LessonOutcome
    quality_rating: Rating | None = None
    remarks: Remarks = None


class ProgressUpdate(PortionIn):
    """Only the fields sent change; the portion is checked again as a whole."""

    page_from: LessonPage | None = None
    page_to: LessonPage | None = None
    book_id: uuid.UUID | None = None
    subject_id: uuid.UUID | None = None
    entry_date: date | None = None
    lesson_type: LessonType | None = None
    outcome: LessonOutcome | None = None
    quality_rating: Rating | None = None
    remarks: Remarks = None


class VoidRequest(APIModel):
    reason: Annotated[str, StringConstraints(min_length=1, max_length=300)]


class SubjectRef(APIModel):
    id: uuid.UUID
    name: str
    kind: SubjectKind


class BookRef(APIModel):
    id: uuid.UUID
    title: str


class ProgressPublic(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID
    subject: SubjectRef
    entry_date: date
    lesson_type: LessonType
    surah_from: int | None
    ayah_from: int | None
    surah_to: int | None
    ayah_to: int | None
    page_from: int | None
    page_to: int | None
    book_lesson: int | None
    portion_text: str | None
    book: BookRef | None = None
    quality_rating: int | None
    outcome: LessonOutcome
    remarks: str | None
    created_at: datetime


class ProgressMuallim(ProgressPublic):
    recorded_by: uuid.UUID
    voided_at: datetime | None
    void_reason: str | None
    updated_at: datetime


class ProgressPage(APIModel):
    items: list[ProgressMuallim] | list[ProgressPublic]
    total: int
    limit: int
    offset: int


class SubjectProgress(APIModel):
    """MU-026: where a student is in one subject."""

    subject: SubjectRef
    latest: ProgressPublic
    entries_last_30_days: int
    average_rating_last_30_days: float | None


class AuditEntry(APIModel):
    id: int
    action: str
    actor_name: str | None
    created_at: datetime
    changes: dict[str, object] | None


LessonTypeFilter = LessonType
IncludeVoided = Literal["true", "false"]
