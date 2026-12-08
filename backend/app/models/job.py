import uuid
from datetime import datetime
from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.base import Base, JSONType, TimestampMixin, UUIDMixin

EmbeddingType = Vector(1536).with_variant(JSON(), "sqlite")


class JobListing(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "job_listings"
    __table_args__ = (
        UniqueConstraint("user_id", "external_hash", name="uq_job_listings_user_hash"),
        Index("ix_job_listings_user_posted", "user_id", "posted_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    company: Mapped[str] = mapped_column(String(160), nullable=False)
    company_about: Mapped[str] = mapped_column(Text, nullable=False, default="")
    location: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    workplace: Mapped[str] = mapped_column(String(32), nullable=False, default="remote")
    employment_type: Mapped[str] = mapped_column(String(32), nullable=False, default="full-time")
    experience_label: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    years_required: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    salary: Mapped[str | None] = mapped_column(String(120), nullable=True)
    posted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    responsibilities: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    skills: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    source_name: Mapped[str] = mapped_column(String(80), nullable=False, default="manual")
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    external_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    raw_description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_saved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    analysis: Mapped["JobAnalysis | None"] = relationship(
        back_populates="job_listing", uselist=False, cascade="all, delete-orphan"
    )
    matches: Mapped[list["JobMatch"]] = relationship(back_populates="job_listing", cascade="all, delete-orphan")


class JobAnalysis(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "job_analyses"

    job_listing_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("job_listings.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    required_skills: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    preferred_skills: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    tools: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    education_requirements: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    traceable_spans: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingType, nullable=True)

    job_listing: Mapped["JobListing"] = relationship(back_populates="analysis")


class JobMatch(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "job_matches"
    __table_args__ = (
        UniqueConstraint("user_id", "job_listing_id", name="uq_job_matches_user_job"),
        Index("ix_job_matches_user_overall", "user_id", "overall_score"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    job_listing_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("job_listings.id", ondelete="CASCADE"), nullable=False
    )
    overall_score: Mapped[int] = mapped_column(Integer, nullable=False)
    technical_score: Mapped[int] = mapped_column(Integer, nullable=False)
    experience_score: Mapped[int] = mapped_column(Integer, nullable=False)
    project_score: Mapped[int] = mapped_column(Integer, nullable=False)
    education_score: Mapped[int] = mapped_column(Integer, nullable=False)
    keyword_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    semantic_similarity: Mapped[float | None] = mapped_column(Float, nullable=True)
    matched_skills: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    missing_skills: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    suggestions: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    weights_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)

    job_listing: Mapped["JobListing"] = relationship(back_populates="matches")
