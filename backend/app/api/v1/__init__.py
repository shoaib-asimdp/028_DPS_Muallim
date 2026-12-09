from fastapi import APIRouter

from app.api.v1 import auth, health, parents, students, subjects, users

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(students.router)
api_router.include_router(subjects.router)
api_router.include_router(parents.router)
api_router.include_router(users.router)
