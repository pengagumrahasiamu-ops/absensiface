import io
import json
from pathlib import Path
import re
from uuid import UUID
import zipfile

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.security import require_admin
from app.db.session import get_db
from app.models import FaceData, Student, Teacher
from app.schemas.face_enrollment import (
    BulkFaceEnrollmentItemResult,
    BulkFaceEnrollmentResponse,
    FaceSampleItem,
    SingleFaceEnrollmentError,
    SingleFaceEnrollmentResponse,
)
from app.services.face_service import (
    FaceModelNotFoundError,
    decode_image_bytes,
    face_service,
)
from app.services.storage_service import (
    ALLOWED_IMAGE_EXTENSIONS,
    StorageCategory,
    storage_service,
)

router = APIRouter(prefix="/face-enrollment", tags=["face-enrollment"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB per image
MAX_ZIP_BYTES = 100 * 1024 * 1024  # 100 MB per ZIP archive
NISN_FROM_FILENAME_RE = re.compile(r"^([0-9]{4,20})(?:[^0-9].*)?$")


def _sample_to_schema(sample: FaceData) -> FaceSampleItem:
    return FaceSampleItem(
        id=sample.id,
        student_id=sample.student_id,
        foto_referensi_url=storage_service.build_media_url(sample.foto_referensi_url),
        kualitas=float(sample.kualitas),
        is_active=sample.is_active,
        created_at=sample.created_at,
    )


def _infer_ext(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return ext
    return ".jpg"


def _extract_nisn_from_filename(filename: str) -> str | None:
    stem = Path(filename).stem.strip()
    match = NISN_FROM_FILENAME_RE.match(stem)
    if match:
        return match.group(1)
    return None


def _enroll_one_photo_for_student(
    db: Session,
    *,
    student: Student,
    filename: str,
    photo_bytes: bytes,
) -> FaceData:
    if not photo_bytes:
        raise ValueError("Berkas foto kosong.")
    if len(photo_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Ukuran foto melebihi batas 10 MB.")

    image_bgr = decode_image_bytes(photo_bytes)
    emb_result = face_service.extract_embedding(image_bgr)
    if emb_result is None:
        raise ValueError("Wajah tidak terdeteksi pada foto.")

    ext = _infer_ext(filename)
    stored_path = storage_service.save_image(
        StorageCategory.FACE_REFERENCES,
        photo_bytes,
        extension=ext,
        prefix=f"ref_{student.nisn}",
    )

    sample = FaceData(
        student_id=student.id,
        face_embedding=emb_result.embedding,
        foto_referensi_url=stored_path,
        kualitas=emb_result.quality_score,
        is_active=True,
    )
    db.add(sample)
    db.flush()
    return sample


@router.get("/students/{student_id}/samples", response_model=list[FaceSampleItem])
def list_student_face_samples(
    student_id: UUID,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[FaceSampleItem]:
    student = db.get(Student, student_id)
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa tidak ditemukan.",
        )
    samples = db.scalars(
        select(FaceData)
        .where(FaceData.student_id == student_id)
        .order_by(FaceData.created_at.desc())
    ).all()
    return [_sample_to_schema(s) for s in samples]


@router.delete("/samples/{sample_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_face_sample(
    sample_id: UUID,
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    sample = db.get(FaceData, sample_id)
    if sample is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sampel wajah tidak ditemukan.",
        )
    stored_path = sample.foto_referensi_url
    db.delete(sample)
    db.commit()
    try:
        storage_service.delete_by_stored_path(stored_path)
    except Exception:  # noqa: BLE001
        pass
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/single", response_model=SingleFaceEnrollmentResponse)
async def enroll_single_student_faces(
    student_id: UUID = Form(...),
    consent_confirmed: bool = Form(
        ...,
        description="Konfirmasi wajib UU PDP bahwa persetujuan tertulis wali murid sudah diterima sekolah",
    ),
    replace_existing: bool = Form(default=False),
    images: list[UploadFile] = File(...),
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> SingleFaceEnrollmentResponse:
    """Pendaftaran / pembaruan sampel wajah satuan siswa ke pgvector (tanpa retraining)."""
    if not consent_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Persetujuan tertulis wali murid wajib dikonfirmasi sebelum "
                "mendaftarkan data biometrik wajah siswa (UU PDP No. 27/2022)."
            ),
        )
    if not images:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Minimal 1 berkas foto wajah wajib diunggah.",
        )

    student = db.scalar(
        select(Student).where(
            Student.id == student_id,
            Student.status_aktif.is_(True),
        )
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siswa aktif tidak ditemukan.",
        )

    saved_samples: list[FaceData] = []
    errors: list[SingleFaceEnrollmentError] = []

    if replace_existing:
        db.execute(
            update(FaceData)
            .where(FaceData.student_id == student.id, FaceData.is_active.is_(True))
            .values(is_active=False)
        )

    try:
        for upload in images:
            fname = upload.filename or "sample.jpg"
            raw = await upload.read()
            try:
                sample = _enroll_one_photo_for_student(
                    db,
                    student=student,
                    filename=fname,
                    photo_bytes=raw,
                )
                saved_samples.append(sample)
            except ValueError as exc:
                errors.append(SingleFaceEnrollmentError(filename=fname, reason=str(exc)))
    except FaceModelNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    if saved_samples:
        db.commit()
        for sample in saved_samples:
            db.refresh(sample)
    else:
        db.rollback()

    return SingleFaceEnrollmentResponse(
        student_id=student.id,
        student_name=student.nama,
        nisn=student.nisn,
        saved_count=len(saved_samples),
        failed_count=len(errors),
        samples=[_sample_to_schema(s) for s in saved_samples],
        errors=errors,
    )


@router.post("/bulk", response_model=BulkFaceEnrollmentResponse)
async def enroll_bulk_faces(
    consent_confirmed: bool = Form(
        ...,
        description="Konfirmasi wajib UU PDP bahwa persetujuan tertulis wali murid sudah diterima sekolah",
    ),
    replace_existing: bool = Form(default=False),
    nisn_mapping: str | None = Form(
        default=None,
        description='Opsional JSON pemetaan {"nama_file.jpg": "0081234567"}',
    ),
    files: list[UploadFile] = File(...),
    _admin: Teacher = Depends(require_admin),
    db: Session = Depends(get_db),
) -> BulkFaceEnrollmentResponse:
    """Unggah foto massal sesi potret siswa (banyak gambar atau arsip ZIP) ke pgvector."""
    if not consent_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Persetujuan tertulis wali murid wajib dikonfirmasi sebelum "
                "mengunggah foto biometrik massal (UU PDP No. 27/2022)."
            ),
        )
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Minimal 1 berkas foto atau arsip ZIP wajib diunggah.",
        )

    mapping_dict: dict[str, str] = {}
    if nisn_mapping and nisn_mapping.strip():
        try:
            parsed = json.loads(nisn_mapping)
            if not isinstance(parsed, dict):
                raise ValueError("nisn_mapping harus berupa objek JSON.")
            mapping_dict = {
                str(k).strip(): str(v).strip()
                for k, v in parsed.items()
                if str(k).strip() and str(v).strip()
            }
        except (json.JSONDecodeError, ValueError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Format nisn_mapping tidak valid: {exc}",
            ) from exc

    # Kumpulkan pasangan (filename, bytes) dari gambar langsung maupun arsip ZIP
    extracted_items: list[tuple[str, bytes]] = []
    for upload in files:
        fname = Path(upload.filename or "photo.jpg").name
        raw = await upload.read()
        if fname.lower().endswith(".zip"):
            if len(raw) > MAX_ZIP_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"Arsip ZIP '{fname}' melebihi batas 100 MB.",
                )
            try:
                with zipfile.ZipFile(io.BytesIO(raw), "r") as zf:
                    for member in zf.infolist():
                        if member.is_dir():
                            continue
                        if "__MACOSX" in member.filename or Path(member.filename).name.startswith("."):
                            continue
                        member_name = Path(member.filename).name
                        if Path(member_name).suffix.lower() not in ALLOWED_IMAGE_EXTENSIONS:
                            continue
                        extracted_items.append((member_name, zf.read(member)))
            except zipfile.BadZipFile as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Berkas '{fname}' bukan arsip ZIP yang valid.",
                ) from exc
        else:
            extracted_items.append((fname, raw))

    if not extracted_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak ditemukan berkas foto (.jpg/.jpeg/.png/.webp) untuk diproses.",
        )

    active_students = db.scalars(
        select(Student).where(Student.status_aktif.is_(True))
    ).all()
    student_by_nisn = {s.nisn: s for s in active_students}

    replaced_student_ids: set[UUID] = set()
    results: list[BulkFaceEnrollmentItemResult] = []
    succeeded = 0
    failed = 0

    try:
        for fname, photo_bytes in extracted_items:
            resolved_nisn = (
                mapping_dict.get(fname)
                or mapping_dict.get(Path(fname).stem)
                or _extract_nisn_from_filename(fname)
            )
            if not resolved_nisn:
                failed += 1
                results.append(
                    BulkFaceEnrollmentItemResult(
                        filename=fname,
                        nisn=None,
                        status="failed",
                        reason="NISN tidak ditemukan pada nama file maupun tabel pemetaan.",
                    )
                )
                continue

            student = student_by_nisn.get(resolved_nisn)
            if student is None:
                failed += 1
                results.append(
                    BulkFaceEnrollmentItemResult(
                        filename=fname,
                        nisn=resolved_nisn,
                        status="failed",
                        reason=f"Siswa aktif dengan NISN '{resolved_nisn}' tidak ditemukan.",
                    )
                )
                continue

            if replace_existing and student.id not in replaced_student_ids:
                db.execute(
                    update(FaceData)
                    .where(
                        FaceData.student_id == student.id,
                        FaceData.is_active.is_(True),
                    )
                    .values(is_active=False)
                )
                replaced_student_ids.add(student.id)

            try:
                sample = _enroll_one_photo_for_student(
                    db,
                    student=student,
                    filename=fname,
                    photo_bytes=photo_bytes,
                )
                db.commit()
                db.refresh(sample)
                succeeded += 1
                results.append(
                    BulkFaceEnrollmentItemResult(
                        filename=fname,
                        nisn=student.nisn,
                        student_id=student.id,
                        student_name=student.nama,
                        status="success",
                        sample_id=sample.id,
                        quality_score=float(sample.kualitas),
                        reason=None,
                    )
                )
            except ValueError as exc:
                db.rollback()
                failed += 1
                results.append(
                    BulkFaceEnrollmentItemResult(
                        filename=fname,
                        nisn=student.nisn,
                        student_id=student.id,
                        student_name=student.nama,
                        status="failed",
                        reason=str(exc),
                    )
                )
    except FaceModelNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return BulkFaceEnrollmentResponse(
        total_processed=len(results),
        succeeded_count=succeeded,
        failed_count=failed,
        results=results,
    )
