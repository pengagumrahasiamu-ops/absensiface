from pathlib import Path
import re

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import verify_kiosk_key
from app.db.session import get_db
from app.models import AttendanceMethod, AttendanceStatus, Student
from app.schemas.kiosk import KioskNisnAttendanceResponse, KioskScanFaceResponse
from app.services.antispoof_service import (
    AntiSpoofModelNotFoundError,
    antispoof_service,
)
from app.services.attendance_service import GateClosedError, attendance_service
from app.services.face_service import (
    FaceModelNotFoundError,
    decode_image_bytes,
    face_service,
)
from app.services.storage_service import ALLOWED_IMAGE_EXTENSIONS

router = APIRouter(prefix="/kiosk", tags=["kiosk"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
NISN_PATTERN = re.compile(r"^[0-9]{4,20}$")


def _infer_image_extension(upload: UploadFile) -> str:
    if upload.filename:
        ext = Path(upload.filename).suffix.lower()
        if ext in ALLOWED_IMAGE_EXTENSIONS:
            return ext
    content_type = (upload.content_type or "").lower()
    if "png" in content_type:
        return ".png"
    if "webp" in content_type:
        return ".webp"
    return ".jpg"


async def _read_and_validate_photo(upload: UploadFile) -> tuple[bytes, str]:
    image_bytes = await upload.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Berkas foto bukti tidak boleh kosong.",
        )
    if len(image_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Ukuran gambar melebihi batas maksimum 10 MB.",
        )
    try:
        decode_image_bytes(image_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    return image_bytes, _infer_image_extension(upload)


@router.post("/scan-face", response_model=KioskScanFaceResponse)
async def scan_face(
    image: UploadFile = File(..., description="Frame foto wajah tunggal dari kamera kiosk"),
    kiosk_id: str = Depends(verify_kiosk_key),
    db: Session = Depends(get_db),
) -> KioskScanFaceResponse:
    """Endpoint utama pemindaian wajah kiosk (HTTP POST, tanpa WebSocket).

    Urutan eksekusi mutlak (AGENTS.md §4B):
    1. Validasi jam operasional gerbang.
    2. Deteksi lokasi wajah pada frame.
    3. WAJIB jalankan MiniFASNet ONNX terlebih dahulu (anti-spoofing).
       - Bila spoofing: simpan bukti ke spoofing_logs & blokir tombol Input NISN.
    4. Hanya bila wajah asli: jalankan InsightFace + query pgvector.
       - Bila cocok: simpan foto & catat kehadiran (atau kembalikan status ramah jika sudah hadir).
       - Bila tidak cocok: izinkan jalur cadangan Input NISN.
    """
    try:
        schedule, current_dt = attendance_service.ensure_gate_open(db)
    except GateClosedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    image_bytes, photo_ext = await _read_and_validate_photo(image)
    image_bgr = decode_image_bytes(image_bytes)

    try:
        primary_face = face_service.detect_primary_face(image_bgr)
        if primary_face is None:
            return KioskScanFaceResponse(
                result="no_face_detected",
                message="Wajah tidak terdeteksi. Posisikan wajah di dalam panduan kamera.",
                block_nisn=False,
                allow_nisn=False,
            )

        # LANGKAH 1 (WAJIB): Passive Anti-Spoofing (MiniFASNet V2 + V1SE) SEBELUM InsightFace
        spoof_result = antispoof_service.evaluate(
            image_bgr,
            primary_face.bbox,
            db=db,
        )
        if spoof_result.is_spoof:
            attendance_service.record_spoofing_incident(
                db,
                kiosk_id=kiosk_id,
                spoofing_score=spoof_result.spoofing_score_decimal,
                photo_bytes=image_bytes,
                photo_extension=photo_ext,
            )
            return KioskScanFaceResponse(
                result="spoofing_detected",
                message=(
                    "Indikasi kecurangan terdeteksi. Jalur Input NISN diblokir, "
                    "silakan menghadap Guru Piket."
                ),
                block_nisn=True,
                allow_nisn=False,
            )

        # LANGKAH 2: Wajah asli -> ekstraksi embedding 512-d InsightFace + pencarian pgvector
        embedding_result = face_service.extract_embedding(image_bgr, primary_face)
        if embedding_result is None:
            return KioskScanFaceResponse(
                result="unrecognized",
                message="Wajah belum dikenali. Silakan gunakan tombol Input NISN.",
                block_nisn=False,
                allow_nisn=True,
            )

        match_result = face_service.match_embedding(db, embedding_result.embedding)
        if not match_result.matched or match_result.student_id is None:
            return KioskScanFaceResponse(
                result="unrecognized",
                message="Wajah belum dikenali. Silakan gunakan tombol Input NISN.",
                block_nisn=False,
                allow_nisn=True,
            )

        student = db.scalar(
            select(Student).where(
                Student.id == match_result.student_id,
                Student.status_aktif.is_(True),
            )
        )
        if student is None:
            return KioskScanFaceResponse(
                result="unrecognized",
                message="Data siswa aktif tidak ditemukan. Silakan gunakan tombol Input NISN.",
                block_nisn=False,
                allow_nisn=True,
            )

        recorded = attendance_service.record_gate_attendance(
            db,
            student=student,
            metode=AttendanceMethod.WAJAH,
            photo_bytes=image_bytes,
            photo_extension=photo_ext,
            now=current_dt,
            schedule=schedule,
        )
    except (AntiSpoofModelNotFoundError, FaceModelNotFoundError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    att = recorded.attendance
    jam_masuk_str = att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None

    if recorded.already_excused:
        status_label = "Sakit" if att.status == AttendanceStatus.SAKIT else "Izin"
        return KioskScanFaceResponse(
            result="already_excused",
            message=(
                f"Status Anda hari ini tercatat {status_label}. "
                "Silakan menuju Guru Piket untuk koreksi kehadiran."
            ),
            block_nisn=False,
            allow_nisn=False,
            student_name=recorded.student_name,
            status=att.status,
            jam_masuk=None,
            menit_terlambat=None,
        )

    if recorded.already_recorded:
        return KioskScanFaceResponse(
            result="already_recorded",
            message=f"{recorded.student_name}, Anda sudah tercatat hadir hari ini.",
            block_nisn=False,
            allow_nisn=False,
            student_name=recorded.student_name,
            status=att.status,
            jam_masuk=jam_masuk_str,
            menit_terlambat=att.menit_terlambat,
        )

    if att.status == AttendanceStatus.TERLAMBAT:
        feedback_msg = (
            f"Selamat pagi {recorded.student_name}. Tercatat terlambat "
            f"{att.menit_terlambat or 0} menit, silakan masuk."
        )
    else:
        feedback_msg = f"Selamat pagi {recorded.student_name}. Tepat waktu, silakan masuk."

    return KioskScanFaceResponse(
        result="matched",
        message=feedback_msg,
        block_nisn=False,
        allow_nisn=False,
        student_name=recorded.student_name,
        status=att.status,
        jam_masuk=jam_masuk_str,
        menit_terlambat=att.menit_terlambat,
    )


@router.post(
    "/attendance-nisn",
    response_model=KioskNisnAttendanceResponse,
    responses={404: {"description": "NISN tidak ditemukan pada siswa aktif"}},
)
async def attendance_nisn(
    nisn: str = Form(..., description="Nomor Induk Siswa Nasional (angka)"),
    image: UploadFile = File(
        ..., description="Foto bukti jepretan kamera kiosk untuk audit Patroli NISN"
    ),
    _kiosk_id: str = Depends(verify_kiosk_key),
    db: Session = Depends(get_db),
) -> KioskNisnAttendanceResponse | JSONResponse:
    """Jalur cadangan absensi gerbang lewat Input NISN + foto bukti otomatis."""
    try:
        schedule, current_dt = attendance_service.ensure_gate_open(db)
    except GateClosedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    cleaned_nisn = nisn.strip()
    if not NISN_PATTERN.match(cleaned_nisn):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Format NISN tidak valid. Masukkan angka NISN yang benar.",
        )

    image_bytes, photo_ext = await _read_and_validate_photo(image)

    student = db.scalar(
        select(Student).where(
            Student.nisn == cleaned_nisn,
            Student.status_aktif.is_(True),
        )
    )
    if student is None:
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={
                "status": "nisn_not_found",
                "detail": "NISN tidak ditemukan. Silakan menuju Guru Piket.",
            },
        )

    recorded = attendance_service.record_gate_attendance(
        db,
        student=student,
        metode=AttendanceMethod.NISN,
        photo_bytes=image_bytes,
        photo_extension=photo_ext,
        now=current_dt,
        schedule=schedule,
    )
    att = recorded.attendance
    jam_masuk_str = att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None

    if recorded.already_excused:
        status_label = "Sakit" if att.status == AttendanceStatus.SAKIT else "Izin"
        return KioskNisnAttendanceResponse(
            result="already_excused",
            message=(
                f"Status Anda hari ini tercatat {status_label}. "
                "Silakan menuju Guru Piket untuk koreksi kehadiran."
            ),
            student_name=recorded.student_name,
            status=att.status,
            jam_masuk=None,
            menit_terlambat=None,
        )

    if recorded.already_recorded:
        return KioskNisnAttendanceResponse(
            result="already_recorded",
            message=f"{recorded.student_name}, Anda sudah tercatat hadir hari ini.",
            student_name=recorded.student_name,
            status=att.status,
            jam_masuk=jam_masuk_str,
            menit_terlambat=att.menit_terlambat,
        )

    if att.status == AttendanceStatus.TERLAMBAT:
        feedback_msg = (
            f"Selamat pagi {recorded.student_name}. Kehadiran via NISN tercatat "
            f"terlambat {att.menit_terlambat or 0} menit, silakan masuk."
        )
    else:
        feedback_msg = (
            f"Selamat pagi {recorded.student_name}. Kehadiran via NISN tercatat "
            "tepat waktu, silakan masuk."
        )

    return KioskNisnAttendanceResponse(
        result="recorded",
        message=feedback_msg,
        student_name=recorded.student_name,
        status=att.status,
        jam_masuk=jam_masuk_str,
        menit_terlambat=att.menit_terlambat,
    )
