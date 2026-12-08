"""Initial EZapply schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-08
"""
from alembic import op
import sqlalchemy as sa
from app.database.base import Base
import app.models  # noqa: F401

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None

USER_OWNED_TABLES = [
    "career_profiles",
    "notification_preferences",
    "refresh_tokens",
    "password_reset_tokens",
    "resumes",
    "job_listings",
    "job_matches",
    "contacts",
    "saved_contacts",
    "applications",
    "outreach_drafts",
    "approvals",
    "follow_ups",
    "activity_logs",
]


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    Base.metadata.create_all(bind=bind)

    if bind.dialect.name == "postgresql":
        for table in USER_OWNED_TABLES:
            op.execute(sa.text(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY"))
            op.execute(
                sa.text(
                    f"CREATE POLICY {table}_owner_policy ON {table} "
                    "USING (user_id::text = current_setting('app.current_user_id', true)) "
                    "WITH CHECK (user_id::text = current_setting('app.current_user_id', true))"
                )
            )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in USER_OWNED_TABLES:
            op.execute(sa.text(f"DROP POLICY IF EXISTS {table}_owner_policy ON {table}"))
            op.execute(sa.text(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY"))

    Base.metadata.drop_all(bind=bind)
