from fastapi import APIRouter
from app.modules.applications.router import router as applications_router
from app.modules.auth.router import router as auth_router
from app.modules.documents.router import facts_router, router as documents_router
from app.modules.intelligence.router import router as intelligence_router
from app.modules.privacy.router import router as privacy_router
from app.modules.profile.router import router as profile_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(profile_router)
api_router.include_router(documents_router)
api_router.include_router(facts_router)
api_router.include_router(applications_router)
api_router.include_router(intelligence_router)
api_router.include_router(privacy_router)
