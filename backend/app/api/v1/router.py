from fastapi import APIRouter

from app.api.v1 import (
    auth,
    face_enrollment,
    health,
    kiosk,
    master_data,
    media,
    notifications,
    patroli_nisn,
    piket,
    reports,
    settings,
    spoofing_logs,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(media.router)
api_router.include_router(kiosk.router)
api_router.include_router(piket.router)
api_router.include_router(patroli_nisn.router)
api_router.include_router(spoofing_logs.router)
api_router.include_router(notifications.router)
api_router.include_router(reports.router)
api_router.include_router(master_data.router)
api_router.include_router(face_enrollment.router)
api_router.include_router(settings.router)
