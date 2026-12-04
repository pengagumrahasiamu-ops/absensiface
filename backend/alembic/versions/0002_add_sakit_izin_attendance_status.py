"""add_sakit_izin_attendance_status

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-04 15:55:00.000000

"""
from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Menambahkan nilai ENUM 'sakit' dan 'izin' secara eksplisit ke attendance_status."""
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'sakit';")
        op.execute("ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'izin';")


def downgrade() -> None:
    """PostgreSQL tidak mendukung penghapusan nilai ENUM individual secara langsung."""
    raise NotImplementedError(
        "Downgrade ENUM PostgreSQL untuk penghapusan nilai 'sakit'/'izin' memerlukan "
        "pembuatan ulang tipe attendance_status secara manual."
    )
