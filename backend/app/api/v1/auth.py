from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, get_current_user, verify_password
from app.db.session import get_db
from app.models import Teacher
from app.schemas.auth import LoginRequest, TokenResponse, UserProfile

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    normalized_email = payload.email.strip().lower()
    teacher = db.scalar(
        select(Teacher).where(func.lower(Teacher.email) == normalized_email)
    )

    if (
        teacher is None
        or not teacher.is_active
        or not verify_password(payload.password, teacher.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email atau kata sandi salah, atau akun tidak aktif.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token, expires_in = create_access_token(
        subject=teacher.id,
        role=teacher.role,
    )
    return TokenResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserProfile.model_validate(teacher),
    )


@router.get("/me", response_model=UserProfile)
def get_me(current_user: Teacher = Depends(get_current_user)) -> UserProfile:
    return UserProfile.model_validate(current_user)
