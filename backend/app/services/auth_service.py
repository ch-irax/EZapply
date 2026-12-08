from datetime import datetime, timedelta, timezone
from pathlib import Path
import shutil
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.user import User
from app.repositories.auth_repository import AuthRepository
from app.schemas.auth import (
    AuthTokensResponse,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserResponse,
)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


class AuthService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = AuthRepository(db)

    async def _issue_tokens(self, user: User) -> AuthTokensResponse:
        settings = get_settings()
        access_token, expires_in = create_access_token(user.id)
        raw_refresh = generate_opaque_token()
        expires_at = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days)
        await self.repo.create_refresh_token(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=expires_at,
        )
        return AuthTokensResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in=expires_in,
            user=UserResponse(
                id=user.id,
                name=user.name,
                email=user.email,
                is_active=user.is_active,
                created_at=user.created_at,
            ),
        )

    async def register(self, payload: RegisterRequest) -> AuthTokensResponse:
        existing = await self.repo.get_user_by_email(payload.email)
        if existing is not None:
            raise AppError("An account with this email already exists.", status.HTTP_409_CONFLICT, "email_in_use")

        user = await self.repo.create_user(
            name=payload.name,
            email=payload.email,
            password_hash=hash_password(payload.password),
        )
        tokens = await self._issue_tokens(user)
        await self.db.commit()
        return tokens

    async def login(self, payload: LoginRequest) -> AuthTokensResponse:
        user = await self.repo.get_user_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.password_hash):
            raise AppError("Invalid email or password.", status.HTTP_401_UNAUTHORIZED, "invalid_credentials")
        if not user.is_active:
            raise AppError("Account is disabled.", status.HTTP_403_FORBIDDEN, "account_disabled")

        tokens = await self._issue_tokens(user)
        await self.db.commit()
        return tokens

    async def refresh(self, raw_refresh_token: str) -> AuthTokensResponse:
        now = datetime.now(timezone.utc)
        record = await self.repo.get_refresh_token(hash_token(raw_refresh_token))
        if record is None or record.revoked_at is not None or _as_utc(record.expires_at) <= now:
            raise AppError("Invalid or expired refresh token.", status.HTTP_401_UNAUTHORIZED, "invalid_refresh_token")

        user = await self.repo.get_user_by_id(record.user_id)
        if user is None or not user.is_active:
            raise AppError("Invalid or expired refresh token.", status.HTTP_401_UNAUTHORIZED, "invalid_refresh_token")

        record.revoked_at = now
        tokens = await self._issue_tokens(user)
        await self.db.commit()
        return tokens

    async def logout(self, user: User, raw_refresh_token: str) -> None:
        now = datetime.now(timezone.utc)
        record = await self.repo.get_refresh_token(hash_token(raw_refresh_token))
        if record is not None and record.user_id == user.id and record.revoked_at is None:
            record.revoked_at = now
            await self.db.commit()

    async def request_password_reset(self, email: str) -> str | None:
        user = await self.repo.get_user_by_email(email)
        if user is None or not user.is_active:
            return None

        raw_token = generate_opaque_token()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
        await self.repo.create_password_reset_token(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=expires_at,
        )
        await self.db.commit()
        return raw_token

    async def reset_password(self, payload: ResetPasswordRequest) -> None:
        now = datetime.now(timezone.utc)
        record = await self.repo.get_password_reset_token(hash_token(payload.token))
        if record is None or record.used_at is not None or _as_utc(record.expires_at) <= now:
            raise AppError("Invalid or expired reset token.", status.HTTP_400_BAD_REQUEST, "invalid_reset_token")

        user = await self.repo.get_user_by_id(record.user_id)
        if user is None or not user.is_active:
            raise AppError("Invalid or expired reset token.", status.HTTP_400_BAD_REQUEST, "invalid_reset_token")

        user.password_hash = hash_password(payload.new_password)
        record.used_at = now
        await self.repo.revoke_all_refresh_tokens(user.id, now)
        await self.db.commit()

    async def delete_account(self, user: User) -> None:
        settings = get_settings()
        base_dir = Path(settings.upload_dir).resolve()
        user_dir = (base_dir / str(user.id)).resolve()
        if user_dir.is_relative_to(base_dir) and user_dir.exists():
            shutil.rmtree(user_dir, ignore_errors=True)
        await self.repo.delete_user(user)
        await self.db.commit()
