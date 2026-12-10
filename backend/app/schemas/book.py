"""Book schemas (MU-070)."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import StringConstraints

from app.models import BookSource
from app.schemas.base import APIModel
from app.schemas.progress import SubjectRef

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Url = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class BookLink(APIModel):
    title: Title
    subject_id: uuid.UUID | None = None
    url: Url


class BookUpdate(APIModel):
    """Only the fields sent change. ``archived`` hides it from new lessons."""

    title: Title | None = None
    subject_id: uuid.UUID | None = None
    archived: bool | None = None


class BookOut(APIModel):
    id: uuid.UUID
    title: str
    subject: SubjectRef | None
    source: BookSource
    source_url: str | None
    page_count: int
    size_bytes: int
    archived_at: datetime | None
    created_at: datetime


class BookPages(BookOut):
    """With what the reader needs: page sizes and a token for the page images."""

    page_sizes: list[list[float]]
    page_token: str
    page_token_expires_at: datetime
