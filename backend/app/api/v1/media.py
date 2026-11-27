from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.core.security import get_current_user
from app.models import Teacher
from app.services.storage_service import (
    InvalidStoragePathError,
    StorageFileNotFoundError,
    storage_service,
)

router = APIRouter(prefix="/media", tags=["media"])


@router.get("/{category}/{filename}")
def get_protected_media(
    category: str,
    filename: str,
    _current_user: Teacher = Depends(get_current_user),
) -> FileResponse:
    """Menyajikan foto dari folder storage/ dengan proteksi Bearer JWT."""
    try:
        file_path = storage_service.resolve_file_path(category, filename)
    except InvalidStoragePathError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except StorageFileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return FileResponse(
        path=file_path,
        media_type=storage_service.guess_media_type(file_path),
        headers={"Cache-Control": "private, max-age=300"},
    )
