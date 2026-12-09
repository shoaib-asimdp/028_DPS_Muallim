"""Subject and Qur'an reference schemas."""

import uuid
from typing import Annotated

from pydantic import Field, StringConstraints

from app.models import SubjectKind
from app.schemas.base import APIModel

SubjectName = Annotated[str, StringConstraints(min_length=1, max_length=80)]
SortOrder = Annotated[int, Field(ge=0, le=999)]


class SubjectCreate(APIModel):
    name: SubjectName
    kind: SubjectKind = SubjectKind.OTHER
    sort_order: SortOrder | None = None  # default: after the last subject


class SubjectUpdate(APIModel):
    """Rename, reorder, change kind, or deactivate (``is_active=false``); no delete."""

    name: SubjectName | None = None
    kind: SubjectKind | None = None
    sort_order: SortOrder | None = None
    is_active: bool | None = None


class SubjectOut(APIModel):
    id: uuid.UUID
    name: str
    kind: SubjectKind
    sort_order: int
    is_active: bool


class SurahOut(APIModel):
    id: int
    name_en: str
    name_ar: str
    ayah_count: int
