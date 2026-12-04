import csv
from datetime import date, timedelta
import io
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fpdf import FPDF
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, aliased

from app.core.security import require_staff
from app.db.session import get_db
from app.models import (
    Attendance,
    AttendanceMethod,
    AttendanceStatus,
    SchoolClass,
    Student,
    Teacher,
)
from app.schemas.reports import (
    DailyReportItem,
    DailyReportResponse,
    DailyReportSummary,
    ReportClassOption,
    ReportHighlightItem,
    ReportHighlightsResponse,
)
from app.services.attendance_service import attendance_service

router = APIRouter(prefix="/reports", tags=["reports"])

REPORT_TITLE = "Rekap Akses Gerbang — SMAN 3 Bontang"
REPORT_DISCLAIMER = (
    "Catatan: Dokumen ini adalah Rekap Akses Gerbang (bukti fisik masuk gerbang) "
    "dan bukan rekap absensi kelas/mata pelajaran final sekolah."
)

STATUS_LABELS: dict[AttendanceStatus, str] = {
    AttendanceStatus.TEPAT_WAKTU: "Tepat Waktu",
    AttendanceStatus.TERLAMBAT: "Terlambat",
    AttendanceStatus.TIDAK_HADIR: "Tidak Hadir",
    AttendanceStatus.SAKIT: "Sakit",
    AttendanceStatus.IZIN: "Izin",
}

METHOD_LABELS: dict[AttendanceMethod, str] = {
    AttendanceMethod.WAJAH: "Scan Wajah",
    AttendanceMethod.NISN: "Input NISN",
    AttendanceMethod.MANUAL: "Manual Piket",
}


def _resolve_date_range(
    start_date: date | None,
    end_date: date | None,
    *,
    default_span_days: int = 0,
) -> tuple[date, date]:
    today = attendance_service.now_school().date()
    resolved_end = end_date or start_date or today
    if start_date is not None:
        resolved_start = start_date
    elif default_span_days > 0:
        resolved_start = resolved_end - timedelta(days=default_span_days)
    else:
        resolved_start = resolved_end

    if resolved_start > resolved_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tanggal mulai tidak boleh lebih besar daripada tanggal akhir.",
        )
    return resolved_start, resolved_end


def _query_daily_items(
    db: Session,
    *,
    start_date: date,
    end_date: date,
    class_id: UUID | None,
    status_filter: AttendanceStatus | None,
    metode_filter: AttendanceMethod | None,
) -> list[DailyReportItem]:
    recorder = aliased(Teacher)
    stmt = (
        select(Attendance, Student, SchoolClass, recorder.nama)
        .join(Student, Attendance.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .outerjoin(recorder, Attendance.dicatat_oleh == recorder.id)
        .where(
            Attendance.tanggal >= start_date,
            Attendance.tanggal <= end_date,
        )
    )

    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)
    if status_filter is not None:
        stmt = stmt.where(Attendance.status == status_filter)
    if metode_filter is not None:
        stmt = stmt.where(Attendance.metode == metode_filter)

    stmt = stmt.order_by(
        Attendance.tanggal.desc(),
        SchoolClass.nama_kelas.asc(),
        Student.nama.asc(),
    )
    rows = db.execute(stmt).all()

    return [
        DailyReportItem(
            attendance_id=att.id,
            tanggal=att.tanggal,
            student_id=student.id,
            nisn=student.nisn,
            student_name=student.nama,
            class_id=school_class.id,
            nama_kelas=school_class.nama_kelas,
            jam_masuk=att.jam_masuk.strftime("%H:%M:%S") if att.jam_masuk else None,
            metode=att.metode,
            status=att.status,
            menit_terlambat=att.menit_terlambat,
            dicatat_oleh_nama=recorder_name,
            catatan=att.catatan,
        )
        for att, student, school_class, recorder_name in rows
    ]


def _compute_summary(items: list[DailyReportItem]) -> DailyReportSummary:
    return DailyReportSummary(
        total=len(items),
        tepat_waktu_count=sum(
            1 for i in items if i.status == AttendanceStatus.TEPAT_WAKTU
        ),
        terlambat_count=sum(
            1 for i in items if i.status == AttendanceStatus.TERLAMBAT
        ),
        tidak_hadir_count=sum(
            1 for i in items if i.status == AttendanceStatus.TIDAK_HADIR
        ),
        sakit_count=sum(1 for i in items if i.status == AttendanceStatus.SAKIT),
        izin_count=sum(1 for i in items if i.status == AttendanceStatus.IZIN),
        wajah_count=sum(1 for i in items if i.metode == AttendanceMethod.WAJAH),
        nisn_count=sum(1 for i in items if i.metode == AttendanceMethod.NISN),
        manual_count=sum(1 for i in items if i.metode == AttendanceMethod.MANUAL),
    )


@router.get("/daily", response_model=DailyReportResponse)
def get_daily_report(
    start_date: date | None = Query(default=None, description="Tanggal mulai (YYYY-MM-DD)"),
    end_date: date | None = Query(default=None, description="Tanggal akhir (YYYY-MM-DD)"),
    class_id: UUID | None = Query(default=None),
    status_filter: AttendanceStatus | None = Query(default=None, alias="status"),
    metode: AttendanceMethod | None = Query(default=None),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> DailyReportResponse:
    """Daftar Rekap Akses Gerbang harian / rentang tanggal dengan filter lengkap."""
    resolved_start, resolved_end = _resolve_date_range(start_date, end_date)
    items = _query_daily_items(
        db,
        start_date=resolved_start,
        end_date=resolved_end,
        class_id=class_id,
        status_filter=status_filter,
        metode_filter=metode,
    )
    classes = db.scalars(
        select(SchoolClass).order_by(SchoolClass.nama_kelas.asc())
    ).all()

    return DailyReportResponse(
        report_title=REPORT_TITLE,
        disclaimer=REPORT_DISCLAIMER,
        start_date=resolved_start,
        end_date=resolved_end,
        summary=_compute_summary(items),
        available_classes=[
            ReportClassOption(id=c.id, nama_kelas=c.nama_kelas) for c in classes
        ],
        items=items,
    )


@router.get("/highlights", response_model=ReportHighlightsResponse)
def get_report_highlights(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    class_id: UUID | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> ReportHighlightsResponse:
    """Sorotan siswa yang paling sering terlambat atau tidak tercatat masuk gerbang."""
    resolved_start, resolved_end = _resolve_date_range(
        start_date, end_date, default_span_days=30
    )

    late_count_expr = func.sum(
        case((Attendance.status == AttendanceStatus.TERLAMBAT, 1), else_=0)
    ).label("terlambat_count")
    late_minutes_expr = func.coalesce(
        func.sum(
            case(
                (Attendance.status == AttendanceStatus.TERLAMBAT, Attendance.menit_terlambat),
                else_=0,
            )
        ),
        0,
    ).label("total_menit_terlambat")
    absent_count_expr = func.sum(
        case((Attendance.status == AttendanceStatus.TIDAK_HADIR, 1), else_=0)
    ).label("tidak_hadir_count")
    ontime_count_expr = func.sum(
        case((Attendance.status == AttendanceStatus.TEPAT_WAKTU, 1), else_=0)
    ).label("tepat_waktu_count")
    total_issues_expr = (late_count_expr + absent_count_expr).label("total_issues")

    stmt = (
        select(
            Student.id,
            Student.nisn,
            Student.nama,
            SchoolClass.id,
            SchoolClass.nama_kelas,
            late_count_expr,
            late_minutes_expr,
            absent_count_expr,
            ontime_count_expr,
            total_issues_expr,
        )
        .join(Student, Attendance.student_id == Student.id)
        .join(SchoolClass, Student.class_id == SchoolClass.id)
        .where(
            Attendance.tanggal >= resolved_start,
            Attendance.tanggal <= resolved_end,
            # Pengecualian kritis ISSUE-17: sorotan siswa bermasalah mengeluarkan sakit & izin
            Attendance.status.notin_((AttendanceStatus.SAKIT, AttendanceStatus.IZIN)),
        )
        .group_by(Student.id, Student.nisn, Student.nama, SchoolClass.id, SchoolClass.nama_kelas)
        .having((late_count_expr + absent_count_expr) > 0)
        .order_by(
            total_issues_expr.desc(),
            absent_count_expr.desc(),
            late_count_expr.desc(),
            late_minutes_expr.desc(),
            Student.nama.asc(),
        )
        .limit(limit)
    )
    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)

    rows = db.execute(stmt).all()
    items = [
        ReportHighlightItem(
            student_id=row[0],
            nisn=row[1],
            student_name=row[2],
            class_id=row[3],
            nama_kelas=row[4],
            terlambat_count=int(row[5] or 0),
            total_menit_terlambat=int(row[6] or 0),
            tidak_hadir_count=int(row[7] or 0),
            tepat_waktu_count=int(row[8] or 0),
            total_issues=int(row[9] or 0),
        )
        for row in rows
    ]

    return ReportHighlightsResponse(
        report_title=REPORT_TITLE,
        disclaimer=REPORT_DISCLAIMER,
        start_date=resolved_start,
        end_date=resolved_end,
        total=len(items),
        items=items,
    )


def _export_csv(
    items: list[DailyReportItem],
    start_date: date,
    end_date: date,
    summary: DailyReportSummary,
) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([REPORT_TITLE])
    writer.writerow([f"Periode: {start_date.isoformat()} s/d {end_date.isoformat()}"])
    writer.writerow(
        [
            f"Ringkasan: Total={summary.total} | Tepat Waktu={summary.tepat_waktu_count} | "
            f"Terlambat={summary.terlambat_count} | Tidak Hadir={summary.tidak_hadir_count} | "
            f"Sakit={summary.sakit_count} | Izin={summary.izin_count}"
        ]
    )
    writer.writerow([])
    writer.writerow(
        [
            "Tanggal",
            "NISN",
            "Nama Siswa",
            "Kelas",
            "Jam Masuk (WITA)",
            "Jalur Pencatatan",
            "Status",
            "Menit Terlambat",
            "Dicatat/Ditinjau Oleh",
            "Catatan",
        ]
    )
    for item in items:
        writer.writerow(
            [
                item.tanggal.isoformat(),
                item.nisn,
                item.student_name,
                item.nama_kelas,
                item.jam_masuk[:5] if item.jam_masuk else "-",
                METHOD_LABELS.get(item.metode, "-") if item.metode else "-",
                STATUS_LABELS.get(item.status, item.status.value),
                item.menit_terlambat if item.menit_terlambat is not None else "-",
                item.dicatat_oleh_nama or "-",
                item.catatan or "-",
            ]
        )
    writer.writerow([])
    writer.writerow([REPORT_DISCLAIMER])
    return buf.getvalue().encode("utf-8-sig")


def _export_xlsx(
    items: list[DailyReportItem],
    start_date: date,
    end_date: date,
    summary: DailyReportSummary,
) -> bytes:
    wb = Workbook()
    ws = wb.active
    assert ws is not None
    ws.title = "Rekap Akses Gerbang"

    ws["A1"] = REPORT_TITLE
    ws["A1"].font = Font(bold=True, size=14)
    ws.merge_cells("A1:J1")

    ws["A2"] = f"Periode: {start_date.isoformat()} s/d {end_date.isoformat()}"
    ws.merge_cells("A2:J2")

    ws["A3"] = (
        f"Total: {summary.total} | Tepat Waktu: {summary.tepat_waktu_count} | "
        f"Terlambat: {summary.terlambat_count} | Tidak Hadir: {summary.tidak_hadir_count} | "
        f"Sakit: {summary.sakit_count} | Izin: {summary.izin_count}"
    )
    ws.merge_cells("A3:J3")

    headers = [
        "Tanggal",
        "NISN",
        "Nama Siswa",
        "Kelas",
        "Jam Masuk (WITA)",
        "Jalur",
        "Status",
        "Menit Terlambat",
        "Dicatat/Ditinjau Oleh",
        "Catatan",
    ]
    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")

    header_row = 5
    for col_idx, text_val in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col_idx, value=text_val)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")

    for row_idx, item in enumerate(items, start=header_row + 1):
        ws.cell(row=row_idx, column=1, value=item.tanggal.isoformat())
        ws.cell(row=row_idx, column=2, value=item.nisn)
        ws.cell(row=row_idx, column=3, value=item.student_name)
        ws.cell(row=row_idx, column=4, value=item.nama_kelas)
        ws.cell(
            row=row_idx,
            column=5,
            value=item.jam_masuk[:5] if item.jam_masuk else "-",
        )
        ws.cell(
            row=row_idx,
            column=6,
            value=METHOD_LABELS.get(item.metode, "-") if item.metode else "-",
        )
        ws.cell(
            row=row_idx,
            column=7,
            value=STATUS_LABELS.get(item.status, item.status.value),
        )
        ws.cell(
            row=row_idx,
            column=8,
            value=item.menit_terlambat if item.menit_terlambat is not None else "-",
        )
        ws.cell(row=row_idx, column=9, value=item.dicatat_oleh_nama or "-")
        ws.cell(row=row_idx, column=10, value=item.catatan or "-")

    footer_row = header_row + len(items) + 2
    ws.cell(row=footer_row, column=1, value=REPORT_DISCLAIMER).font = Font(
        italic=True, size=9, color="475569"
    )
    ws.merge_cells(
        start_row=footer_row, start_column=1, end_row=footer_row, end_column=10
    )

    widths = [13, 15, 26, 14, 16, 14, 14, 15, 22, 34]
    for col_idx, width in enumerate(widths, start=1):
        col_letter = ws.cell(row=header_row, column=col_idx).column_letter
        ws.column_dimensions[col_letter].width = width

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


def _ascii_safe(text_val: str) -> str:
    return (
        text_val.replace("—", "-")
        .replace("–", "-")
        .encode("latin-1", errors="replace")
        .decode("latin-1")
    )


class _GateReportPDF(FPDF):
    def __init__(self, period_label: str, printed_at: str) -> None:
        super().__init__(orientation="L", unit="mm", format="A4")
        self.period_label = period_label
        self.printed_at = printed_at

    def header(self) -> None:
        self.set_font("Helvetica", "B", 14)
        self.cell(0, 7, _ascii_safe(REPORT_TITLE), new_x="LMARGIN", new_y="NEXT")
        self.set_font("Helvetica", "", 9)
        self.cell(
            0,
            5,
            _ascii_safe(f"Periode: {self.period_label} | Dicetak: {self.printed_at} WITA"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        self.ln(2)

    def footer(self) -> None:
        self.set_y(-14)
        self.set_font("Helvetica", "I", 8)
        self.cell(
            0,
            5,
            _ascii_safe(f"{REPORT_DISCLAIMER}  |  Halaman {self.page_no()}"),
            align="L",
        )


def _export_pdf(
    items: list[DailyReportItem],
    start_date: date,
    end_date: date,
    summary: DailyReportSummary,
) -> bytes:
    now_str = attendance_service.now_school().strftime("%Y-%m-%d %H:%M")
    period_label = f"{start_date.isoformat()} s/d {end_date.isoformat()}"

    pdf = _GateReportPDF(period_label=period_label, printed_at=now_str)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(
        0,
        6,
        _ascii_safe(
            f"Ringkasan: Total {summary.total} | Tepat Waktu {summary.tepat_waktu_count} | "
            f"Terlambat {summary.terlambat_count} | Tidak Hadir {summary.tidak_hadir_count} | "
            f"Sakit {summary.sakit_count} | Izin {summary.izin_count}"
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(1)

    col_widths = [22, 26, 48, 22, 18, 24, 24, 16, 32, 45]
    headers = [
        "Tanggal",
        "NISN",
        "Nama Siswa",
        "Kelas",
        "Jam",
        "Jalur",
        "Status",
        "Mnt",
        "Pencatat",
        "Catatan",
    ]

    pdf.set_fill_color(15, 118, 110)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 8)
    for width, title in zip(col_widths, headers, strict=True):
        pdf.cell(width, 7, title, border=1, align="C", fill=True)
    pdf.ln()

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "", 8)
    if not items:
        pdf.cell(
            sum(col_widths),
            8,
            "Tidak ada data akses gerbang pada periode & filter yang dipilih.",
            border=1,
            align="C",
        )
        pdf.ln()
    else:
        for item in items:
            row_values = [
                item.tanggal.isoformat(),
                item.nisn,
                item.student_name[:28],
                item.nama_kelas[:14],
                item.jam_masuk[:5] if item.jam_masuk else "-",
                METHOD_LABELS.get(item.metode, "-") if item.metode else "-",
                STATUS_LABELS.get(item.status, item.status.value),
                str(item.menit_terlambat) if item.menit_terlambat is not None else "-",
                (item.dicatat_oleh_nama or "-")[:18],
                (item.catatan or "-")[:28],
            ]
            for width, val in zip(col_widths, row_values, strict=True):
                pdf.cell(width, 6.5, _ascii_safe(val), border=1)
            pdf.ln()

    return bytes(pdf.output())


@router.get("/export")
def export_gate_report(
    export_format: Literal["csv", "pdf", "xlsx"] = Query(
        default="csv", alias="format", description="Format berkas: csv, pdf, atau xlsx"
    ),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    class_id: UUID | None = Query(default=None),
    status_filter: AttendanceStatus | None = Query(default=None, alias="status"),
    metode: AttendanceMethod | None = Query(default=None),
    _current_user: Teacher = Depends(require_staff),
    db: Session = Depends(get_db),
) -> Response:
    """Mengunduh berkas Rekap Akses Gerbang siap cetak (CSV / XLSX / PDF)."""
    resolved_start, resolved_end = _resolve_date_range(start_date, end_date)
    items = _query_daily_items(
        db,
        start_date=resolved_start,
        end_date=resolved_end,
        class_id=class_id,
        status_filter=status_filter,
        metode_filter=metode,
    )
    summary = _compute_summary(items)
    filename_base = (
        f"rekap-akses-gerbang-{resolved_start.isoformat()}_sd_{resolved_end.isoformat()}"
    )

    if export_format == "csv":
        content = _export_csv(items, resolved_start, resolved_end, summary)
        return Response(
            content=content,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{filename_base}.csv"'
            },
        )

    if export_format == "xlsx":
        content = _export_xlsx(items, resolved_start, resolved_end, summary)
        return Response(
            content=content,
            media_type=(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            ),
            headers={
                "Content-Disposition": f'attachment; filename="{filename_base}.xlsx"'
            },
        )

    content = _export_pdf(items, resolved_start, resolved_end, summary)
    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename_base}.pdf"'
        },
    )
