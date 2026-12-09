"""People and records shared by the student, subject and permission tests.

``child_a`` is linked to ``parent`` and has the ``student`` login; ``child_b`` belongs
to nobody. Tokens are issued directly (no password check), which keeps tests fast.
"""

import uuid
from dataclasses import dataclass
from datetime import date, timedelta

import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.core.tokens import create_access_token
from app.models import GuardianRelation, ParentStudentLink, Student, User, UserRole
from tests.conftest import TEST_JWT_SECRET
from tests.factories import make_user


def bearer_for(user: User) -> dict[str, str]:
    token = create_access_token(user, signing_key=TEST_JWT_SECRET, lifetime=timedelta(minutes=15))
    return {"Authorization": f"Bearer {token}"}


@dataclass(frozen=True)
class People:
    muallim: dict[str, str]
    parent: dict[str, str]
    other_parent: dict[str, str]
    student: dict[str, str]
    muallim_id: uuid.UUID
    child_a: uuid.UUID
    child_b: uuid.UUID

    def as_role(self, role: str) -> dict[str, str]:
        headers: dict[str, str] = getattr(self, role)
        return headers


@pytest.fixture
def people(session_factory: sessionmaker[Session]) -> People:
    with session_factory() as db:
        muallim = make_user(
            db, role=UserRole.MUALLIM, login_id="teacher", must_change_password=False
        )
        parent = make_user(db, login_id="parent.a", must_change_password=False)
        other_parent = make_user(db, login_id="parent.b", must_change_password=False)
        student_user = make_user(
            db, role=UserRole.STUDENT, login_id="student.a", must_change_password=False
        )
        child_a = Student(
            full_name="Aisha Khan",
            enrolled_on=date(2026, 1, 10),
            muallim_notes="Needs help with makharij",
            user_id=student_user.id,
        )
        child_b = Student(full_name="Bilal Ahmed", enrolled_on=date(2026, 2, 1))
        db.add_all([child_a, child_b])
        db.flush()
        db.add(
            ParentStudentLink(
                parent_user_id=parent.id,
                student_id=child_a.id,
                relationship=GuardianRelation.MOTHER,
            )
        )
        db.commit()
        return People(
            muallim=bearer_for(muallim),
            parent=bearer_for(parent),
            other_parent=bearer_for(other_parent),
            student=bearer_for(student_user),
            muallim_id=muallim.id,
            child_a=child_a.id,
            child_b=child_b.id,
        )
