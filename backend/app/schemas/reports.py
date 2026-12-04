from datetime import date
from uuid import UUID

from pydantic import BaseModel

from app.models import AttendanceMethod, AttendanceStatus


class ReportClassOption(BaseModel):
    id: UUID
    nama_kelas: str


class DailyReportSummary(BaseModel):
    total: int
    tepat_waktu_count: int
    terlambat_count: int
    tidak_hadir_count: int
    sakit_count: int
    izin_count: int
    wajah_count: int
    nisn_count: int
    manual_count: int


class DailyReportItem(BaseModel):
    attendance_id: UUID
    tanggal: date
    student_id: UUID
    nisn: str
    student_name: str
    class_id: UUID
    nama_kelas: str
    jam_masuk: str | None = None
    metode: AttendanceMethod | None = None
    status: AttendanceStatus
    menit_terlambat: int | None = None
    dicatat_oleh_nama: str | None = None
    catatan: str | None = None


class DailyReportResponse(BaseModel):
    report_title: str
    disclaimer: str
    start_date: date
    end_date: date
    summary: DailyReportSummary
    available_classes: list[ReportClassOption]
    items: list[DailyReportItem]


class ReportHighlightItem(BaseModel):
    student_id: UUID
    nisn: str
    student_name: str
    class_id: UUID
    nama_kelas: str
    terlambat_count: int
    total_menit_terlambat: int
    tidak_hadir_count: int
    tepat_waktu_count: int
    total_issues: int


class ReportHighlightsResponse(BaseModel):
    report_title: str
    disclaimer: str
    start_date: date
    end_date: date
    total: int
    items: list[ReportHighlightItem]
