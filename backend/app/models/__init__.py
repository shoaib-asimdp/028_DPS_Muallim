"""SQLAlchemy models. Import every model module here so Alembic autogenerate sees it.

Each table is added by the user story that needs it, following docs/DATABASE-DESIGN.md.
"""

from app.db.base import Base
from app.models.attendance import AttendanceRecord, AttendanceStatus
from app.models.audit_log import AuditLog
from app.models.book import Book, BookFile, BookSource
from app.models.homework import Homework, HomeworkStatus
from app.models.meeting import MeetingInvitation, MeetingProvider, MeetingRoom
from app.models.mistake import (
    CorrectionResult,
    Mistake,
    MistakeCategory,
    MistakeCorrection,
    MistakeSeverity,
    MistakeStatus,
)
from app.models.notification import Notification, NotificationType
from app.models.progress import LessonOutcome, LessonType, ProgressEntry
from app.models.push_device import PushDevice
from app.models.refresh_token import RefreshToken
from app.models.revision import RevisionItem, RevisionStatus
from app.models.student import GuardianRelation, ParentStudentLink, Student, StudentStatus
from app.models.subject import QuranSurah, Subject, SubjectKind
from app.models.user import User, UserRole

__all__ = [
    "AttendanceRecord",
    "AttendanceStatus",
    "AuditLog",
    "Base",
    "Book",
    "BookFile",
    "BookSource",
    "CorrectionResult",
    "GuardianRelation",
    "Homework",
    "HomeworkStatus",
    "LessonOutcome",
    "LessonType",
    "MeetingInvitation",
    "MeetingProvider",
    "MeetingRoom",
    "Mistake",
    "MistakeCategory",
    "MistakeCorrection",
    "MistakeSeverity",
    "MistakeStatus",
    "Notification",
    "NotificationType",
    "ParentStudentLink",
    "ProgressEntry",
    "PushDevice",
    "QuranSurah",
    "RefreshToken",
    "RevisionItem",
    "RevisionStatus",
    "Student",
    "StudentStatus",
    "Subject",
    "SubjectKind",
    "User",
    "UserRole",
]
