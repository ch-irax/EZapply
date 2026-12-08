import uuid
from datetime import datetime
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.profile import CareerProfile, JobPreference
from app.models.user import NotificationPreference, PasswordResetToken, RefreshToken, User
from app.models.workflow import ActivityLog


class AuthRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_user_by_email(self, email: str) -> User | None:
        result = await self.db.execute(select(User).where(User.email == email.lower()))
        return result.scalar_one_or_none()

    async def get_user_by_id(self, user_id: uuid.UUID) -> User | None:
        result = await self.db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def create_user(self, *, name: str, email: str, password_hash: str) -> User:
        user = User(name=name, email=email.lower(), password_hash=password_hash)
        self.db.add(user)
        await self.db.flush()

        parts = name.split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""
        profile = CareerProfile(
            user_id=user.id,
            first_name=first_name,
            last_name=last_name,
            email=user.email,
            links_json={"linkedin": "", "github": "", "portfolio": ""},
        )
        self.db.add(profile)
        await self.db.flush()

        self.db.add(
            JobPreference(
                career_profile_id=profile.id,
                roles=[],
                locations=[],
                employment_types=["full-time"],
                salary_note="",
            )
        )
        self.db.add(NotificationPreference(user_id=user.id))
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="auth.register",
                summary="Created EZapply account",
                metadata_json={},
            )
        )
        return user

    async def create_refresh_token(self, *, user_id: uuid.UUID, token_hash: str, expires_at: datetime) -> RefreshToken:
        record = RefreshToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self.db.add(record)
        await self.db.flush()
        return record

    async def get_refresh_token(self, token_hash: str) -> RefreshToken | None:
        result = await self.db.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        return result.scalar_one_or_none()

    async def revoke_all_refresh_tokens(self, user_id: uuid.UUID, now: datetime) -> None:
        await self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )

    async def create_password_reset_token(
        self, *, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> PasswordResetToken:
        record = PasswordResetToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self.db.add(record)
        await self.db.flush()
        return record

    async def get_password_reset_token(self, token_hash: str) -> PasswordResetToken | None:
        result = await self.db.execute(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash))
        return result.scalar_one_or_none()

    async def delete_user(self, user: User) -> None:
        await self.db.delete(user)
