"""``users``: one row per account (DATABASE-DESIGN §3.1)."""

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    Index,
    Integer,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin

LOGIN_ID_PATTERN = r"^[A-Za-z0-9._+-]{3,64}$"


class UserRole(enum.StrEnum):
    MUALLIM = "muallim"
    PARENT = "parent"
    STUDENT = "student"


user_role_enum = Enum(
    UserRole,
    name="user_role",
    values_callable=lambda roles: [role.value for role in roles],
    validate_strings=True,
)


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    role: Mapped[UserRole] = mapped_column(user_role_enum)
    login_id: Mapped[str] = mapped_column(String(64))
    full_name: Mapped[str] = mapped_column(String(120))
    # Contact number for parents only; never stored for students (data minimisation).
    phone: Mapped[str | None] = mapped_column(String(20))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    must_change_password: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    token_version: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    failed_login_count: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        # Login IDs are unique regardless of case ("Aisha" and "aisha" clash).
        Index("uq_users_login_id_lower", func.lower(login_id), unique=True),
        # Business rule BR1: at most one Muallim, enforced by the database.
        Index(
            "uq_users_single_muallim",
            role,
            unique=True,
            postgresql_where=text("role = 'muallim'"),
        ),
        CheckConstraint("failed_login_count >= 0", name="failed_login_count_non_negative"),
        CheckConstraint(f"login_id ~ '{LOGIN_ID_PATTERN}'", name="login_id_format"),
        CheckConstraint("length(btrim(full_name)) > 0", name="full_name_not_blank"),
        CheckConstraint("phone IS NULL OR role = 'parent'", name="phone_parents_only"),
    )

    def __repr__(self) -> str:  # never include the password hash
        return f"User(id={self.id}, role={self.role.value}, login_id={self.login_id!r})"
