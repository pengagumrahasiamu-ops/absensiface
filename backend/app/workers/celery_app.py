from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery_app = Celery(
    "absensi_kiosk",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["app.workers.tasks", "app.workers.scheduler"],
)

celery_app.conf.update(
    timezone=settings.SCHOOL_TIMEZONE,
    enable_utc=True,
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    task_track_started=True,
    beat_schedule={
        "sweep-absent-students-every-minute": {
            "task": "app.workers.scheduler.sweep_absent_students",
            "schedule": crontab(minute="*"),
        },
    },
)
