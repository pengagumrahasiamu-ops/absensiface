# Backend Image — FastAPI + Celery Worker + Celery Beat + ONNX Runtime CPU
# Digunakan bersama oleh layanan `backend`, `worker`, dan `scheduler`.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Makassar \
    STORAGE_ROOT=/data/storage \
    MODELS_DIR=/data/models

WORKDIR /app

# Pustaka sistem minimal untuk OpenCV headless, ONNX Runtime CPU, timezone WITA, & healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libglib2.0-0 \
    libgomp1 \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt /app/requirements.txt
RUN pip install --upgrade pip && pip install -r /app/requirements.txt

COPY alembic.ini /app/alembic.ini
COPY alembic /app/alembic
COPY app /app/app
COPY scripts /app/scripts

RUN mkdir -p /data/storage/attendance_photos \
    /data/storage/face_references \
    /data/storage/spoofing_evidence \
    /data/models

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
