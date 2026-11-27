from collections.abc import Callable
from datetime import UTC, datetime, timedelta
import hmac
from uuid import UUID

import bcrypt
from fastapi import Depends, HTTPException, Security, status
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer
import jwt
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models import Teacher, TeacherRole

JWT_ALGORITHM = "HS256"

bearer_scheme = HTTPBearer(auto_error=False)
kiosk_api_key_header = APIKeyHeader(name="X-Kiosk-API-Key", auto_error=False)


def hash_password(plain_password: str) -> str:
    return bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(
    subject: str | UUID,
    role: TeacherRole,
    expires_delta: timedelta | None = None,
) -> tuple[str, int]:
    expire_delta = expires_delta or timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    now = datetime.now(UTC)
    expire = now + expire_delta
    payload = {
        "sub": str(subject),
        "role": role.value,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    encoded_jwt = jwt.encode(payload, settings.SECRET_KEY, algorithm=JWT_ALGORITHM)
    return encoded_jwt, int(expire_delta.total_seconds())


def decode_access_token(token: str) -> dict[str, object]:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "role", "exp"]},
        )
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token autentikasi tidak valid atau sudah kedaluwarsa.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    return payload


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
    db: Session = Depends(get_db),
) -> Teacher:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi Bearer JWT diperlukan.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    subject = payload.get("sub")
    try:
        teacher_id = UUID(str(subject))
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Payload token tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    teacher = db.scalar(
        select(Teacher).where(Teacher.id == teacher_id, Teacher.is_active.is_(True))
    )
    if teacher is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Akun tidak ditemukan atau sudah dinonaktifkan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return teacher


def require_roles(*allowed_roles: TeacherRole) -> Callable[[Teacher], Teacher]:
    def dependency(current_user: Teacher = Depends(get_current_user)) -> Teacher:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda tidak memiliki hak akses untuk fitur ini.",
            )
        return current_user

    return dependency


require_admin = require_roles(TeacherRole.ADMIN)
require_staff = require_roles(TeacherRole.ADMIN, TeacherRole.GURU_PIKET)


def verify_kiosk_key(
    api_key: str | None = Security(kiosk_api_key_header),
) -> str:
    """Memvalidasi header X-Kiosk-API-Key terhadap KIOSK_API_KEYS di .env.

    Mengembalikan kiosk_id (mis. 'kiosk-1' atau 'kiosk-2') bila cocok.
    """
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header X-Kiosk-API-Key wajib disertakan.",
        )

    matched_kiosk_id: str | None = None
    for kiosk_id, configured_key in settings.KIOSK_API_KEYS.items():
        if hmac.compare_digest(api_key, configured_key):
            matched_kiosk_id = kiosk_id

    if matched_kiosk_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Kunci API kiosk tidak valid.",
        )

    return matched_kiosk_id
