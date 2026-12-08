from fastapi import APIRouter
from app.api.v1.analytics import router as analytics_router
from app.api.v1.applications import router as applications_router
from app.api.v1.approvals import router as approvals_router
from app.api.v1.auth import router as auth_router
from app.api.v1.follow_ups import router as follow_ups_router
from app.api.v1.health import router as health_router
from app.api.v1.jobs import router as jobs_router
from app.api.v1.matches import router as matches_router
from app.api.v1.outreach import router as outreach_router
from app.api.v1.people import router as people_router
from app.api.v1.profile import router as profile_router
from app.api.v1.resumes import router as resumes_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(profile_router)
api_router.include_router(resumes_router)
api_router.include_router(jobs_router)
api_router.include_router(matches_router)
api_router.include_router(people_router)
api_router.include_router(outreach_router)
api_router.include_router(approvals_router)
api_router.include_router(applications_router)
api_router.include_router(follow_ups_router)
api_router.include_router(analytics_router)
