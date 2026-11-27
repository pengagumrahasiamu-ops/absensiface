from datetime import UTC, datetime
from enum import StrEnum
import mimetypes
from pathlib import Path
import re
from uuid import uuid4

from app.core.config import settings

ALLOWED_IMAGE_EXTENSIONS: frozenset[str] = frozenset({".jpg", ".jpeg", ".png", ".webp"})
SAFE_FILENAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$")
SAFE_PREFIX_PATTERN = re.compile(r"[^A-Za-z0-9_-]+")


class StorageCategory(StrEnum):
    ATTENDANCE_PHOTOS = "attendance_photos"
    FACE_REFERENCES = "face_references"
    SPOOFING_EVIDENCE = "spoofing_evidence"


class StorageError(Exception):
    """Kesalahan dasar layanan penyimpanan berkas."""


class InvalidStoragePathError(StorageError):
    """Kategori atau nama berkas tidak valid / terindikasi path traversal."""


class StorageFileNotFoundError(StorageError):
    """Berkas media tidak ditemukan di penyimpanan lokal."""


class StorageService:
    """Layanan penyimpanan gambar lokal terisolasi di bawah STORAGE_ROOT.

    Seluruh akses berkas melewati validasi kategori allowlist dan proteksi
    path traversal agar tidak pernah keluar dari direktori kategori yang sah.
    """

    def __init__(self, root_dir: Path | None = None) -> None:
        self.root_dir = (root_dir or settings.resolved_storage_root).resolve()

    def parse_category(self, category: str | StorageCategory) -> StorageCategory:
        if isinstance(category, StorageCategory):
            return category
        try:
            return StorageCategory(category)
        except ValueError as exc:
            raise InvalidStoragePathError(
                f"Kategori media tidak diizinkan: {category!r}"
            ) from exc

    def _category_dir(self, category: StorageCategory) -> Path:
        base_dir = (self.root_dir / category.value).resolve()
        if not base_dir.is_relative_to(self.root_dir):
            raise InvalidStoragePathError("Direktori kategori keluar dari STORAGE_ROOT.")
        return base_dir

    def _validate_filename(self, filename: str) -> str:
        if (
            not filename
            or "\x00" in filename
            or "/" in filename
            or "\\" in filename
            or ".." in filename
            or Path(filename).name != filename
            or not SAFE_FILENAME_PATTERN.match(filename)
        ):
            raise InvalidStoragePathError("Nama berkas tidak valid.")
        return filename

    def save_image(
        self,
        category: str | StorageCategory,
        content: bytes,
        extension: str = ".jpg",
        prefix: str | None = None,
    ) -> str:
        """Menyimpan byte gambar dan mengembalikan jalur relatif `category/filename`."""
        if not content:
            raise StorageError("Isi berkas gambar tidak boleh kosong.")

        cat = self.parse_category(category)
        ext = extension.lower().strip()
        if not ext.startswith("."):
            ext = f".{ext}"
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise InvalidStoragePathError(f"Ekstensi gambar tidak didukung: {ext!r}")

        category_dir = self._category_dir(cat)
        category_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
        unique_id = uuid4().hex[:12]
        if prefix:
            clean_prefix = SAFE_PREFIX_PATTERN.sub("_", prefix).strip("_")[:40]
            filename = (
                f"{clean_prefix}_{timestamp}_{unique_id}{ext}"
                if clean_prefix
                else f"{timestamp}_{unique_id}{ext}"
            )
        else:
            filename = f"{timestamp}_{unique_id}{ext}"

        safe_name = self._validate_filename(filename)
        target_path = (category_dir / safe_name).resolve()
        if not target_path.is_relative_to(category_dir):
            raise InvalidStoragePathError("Jalur simpan keluar dari direktori kategori.")

        target_path.write_bytes(content)
        return f"{cat.value}/{safe_name}"

    def resolve_file_path(
        self,
        category: str | StorageCategory,
        filename: str,
    ) -> Path:
        """Memvalidasi dan mengembalikan Path absolut berkas yang ada di disk."""
        cat = self.parse_category(category)
        safe_name = self._validate_filename(filename)
        category_dir = self._category_dir(cat)
        candidate = (category_dir / safe_name).resolve()

        if not candidate.is_relative_to(category_dir):
            raise InvalidStoragePathError("Akses keluar dari direktori media ditolak.")
        if not candidate.is_file():
            raise StorageFileNotFoundError(
                f"Berkas media tidak ditemukan: {cat.value}/{safe_name}"
            )
        return candidate

    def delete_file(self, category: str | StorageCategory, filename: str) -> bool:
        """Menghapus berkas secara aman; mengembalikan True bila terhapus."""
        cat = self.parse_category(category)
        safe_name = self._validate_filename(filename)
        category_dir = self._category_dir(cat)
        candidate = (category_dir / safe_name).resolve()

        if not candidate.is_relative_to(category_dir):
            raise InvalidStoragePathError("Penghapusan keluar dari direktori media ditolak.")
        if not candidate.is_file():
            return False

        candidate.unlink()
        return True

    def parse_relative_path(self, stored_path: str) -> tuple[StorageCategory, str]:
        """Memecah nilai kolom DB (`category/filename` atau `/api/v1/media/category/filename`)."""
        normalized = stored_path.strip().lstrip("/")
        media_prefix = "api/v1/media/"
        if normalized.startswith(media_prefix):
            normalized = normalized[len(media_prefix) :]

        parts = normalized.split("/")
        if len(parts) != 2:
            raise InvalidStoragePathError("Format jalur media tidak valid.")
        cat = self.parse_category(parts[0])
        safe_name = self._validate_filename(parts[1])
        return cat, safe_name

    def delete_by_stored_path(self, stored_path: str | None) -> bool:
        if not stored_path:
            return False
        cat, safe_name = self.parse_relative_path(stored_path)
        return self.delete_file(cat, safe_name)

    @staticmethod
    def build_media_url(stored_path: str | None) -> str | None:
        if not stored_path:
            return None
        normalized = stored_path.strip().lstrip("/")
        if normalized.startswith("api/v1/media/"):
            return f"/{normalized}"
        return f"/api/v1/media/{normalized}"

    @staticmethod
    def guess_media_type(file_path: Path) -> str:
        media_type, _ = mimetypes.guess_type(file_path.name)
        return media_type or "application/octet-stream"


storage_service = StorageService()
