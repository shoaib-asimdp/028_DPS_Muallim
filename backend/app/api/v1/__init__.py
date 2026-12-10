from fastapi import APIRouter

from app.api.v1 import (
    attendance,
    audit,
    auth,
    books,
    dashboard,
    devices,
    health,
    homework,
    meetings,
    mistakes,
    notifications,
    parents,
    progress,
    reports,
    revision,
    students,
    subjects,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(students.router)
api_router.include_router(subjects.router)
api_router.include_router(parents.router)
api_router.include_router(users.router)
api_router.include_router(progress.router)
api_router.include_router(audit.router)
api_router.include_router(progress.bulk_router)
api_router.include_router(attendance.router)
api_router.include_router(homework.class_router)
api_router.include_router(homework.router)
api_router.include_router(mistakes.router)
api_router.include_router(revision.due_router)
api_router.include_router(revision.router)
api_router.include_router(notifications.router)
api_router.include_router(devices.router)
api_router.include_router(dashboard.router)
api_router.include_router(reports.router)
api_router.include_router(meetings.router)
api_router.include_router(meetings.own_router)
api_router.include_router(books.router)
