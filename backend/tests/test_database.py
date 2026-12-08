from datetime import datetime, timezone
from pathlib import Path
from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import event, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.schema import CreateTable

from app.database.base import Base
import app.models  # noqa: F401
from app.models import (
    Application,
    CareerProfile,
    JobListing,
    JobMatch,
    User,
)

EXPECTED_CORE_TABLES = {
    "users",
    "career_profiles",
    "resumes",
    "resume_skills",
    "projects",
    "certifications",
    "job_preferences",
    "job_listings",
    "job_analyses",
    "job_matches",
    "contacts",
    "contact_sources",
    "saved_contacts",
    "applications",
    "outreach_drafts",
    "outreach_versions",
    "follow_ups",
    "approvals",
    "activity_logs",
    "notification_preferences",
}


def test_all_core_tables_registered_and_postgresql_ddl_compiles() -> None:
    tables = set(Base.metadata.tables.keys())
    assert EXPECTED_CORE_TABLES.issubset(tables)

    pg_dialect = postgresql.dialect()
    for table in Base.metadata.sorted_tables:
        ddl = str(CreateTable(table).compile(dialect=pg_dialect))
        assert f"CREATE TABLE {table.name}" in ddl


def test_alembic_upgrade_and_downgrade(tmp_path: Path) -> None:
    db_file = tmp_path / "alembic_test.db"
    cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    command.upgrade(cfg, "head")
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")


async def test_constraints_and_cascade_deletes(tmp_path: Path) -> None:
    db_file = tmp_path / "orm_test.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}")

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_fks(dbapi_conn, _conn_record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with factory() as session:
        user = User(email="aria@example.com", name="Aria Sen", password_hash="hashed")
        session.add(user)
        await session.flush()
        user_id = user.id

        profile = CareerProfile(user_id=user.id, first_name="Aria", last_name="Sen", email="aria@example.com")
        job = JobListing(
            user_id=user.id,
            title="Frontend Engineer",
            company="Northline",
            posted_at=datetime.now(timezone.utc),
            external_hash="hash-1",
        )
        session.add_all([profile, job])
        await session.flush()

        app_record = Application(user_id=user.id, job_listing_id=job.id, stage="discovered")
        match = JobMatch(
            user_id=user.id,
            job_listing_id=job.id,
            overall_score=85,
            technical_score=90,
            experience_score=80,
            project_score=85,
            education_score=90,
        )
        session.add_all([app_record, match])
        await session.commit()

        # Duplicate email must fail unique constraint
        session.add(User(email="aria@example.com", name="Dup", password_hash="hashed"))
        with pytest.raises(IntegrityError):
            await session.commit()
        await session.rollback()

        # Cascade delete user removes profile, job, application, match
        loaded_user = await session.get(User, user_id)
        assert loaded_user is not None
        await session.delete(loaded_user)
        await session.commit()

        remaining_profiles = (await session.execute(select(CareerProfile))).scalars().all()
        remaining_apps = (await session.execute(select(Application))).scalars().all()
        assert remaining_profiles == []
        assert remaining_apps == []

    await engine.dispose()
