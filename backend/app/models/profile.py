import uuid
from pgvector.sqlalchemy import Vector
from sqlalchemy import JSON, Boolean, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.base import Base, JSONType, TimestampMixin, UUIDMixin

EmbeddingType = Vector(1536).with_variant(JSON(), "sqlite")


class CareerProfile(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "career_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    first_name: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    last_name: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    headline: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    email: Mapped[str] = mapped_column(String(320), nullable=False, default="")
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    location: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    years_of_experience: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    education_json: Mapped[list[dict]] = mapped_column(JSONType, nullable=False, default=list)
    experience_json: Mapped[list[dict]] = mapped_column(JSONType, nullable=False, default=list)
    links_json: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingType, nullable=True)

    user: Mapped["User"] = relationship(back_populates="career_profile")
    skills: Mapped[list["ResumeSkill"]] = relationship(
        back_populates="career_profile", cascade="all, delete-orphan"
    )
    projects: Mapped[list["Project"]] = relationship(
        back_populates="career_profile", cascade="all, delete-orphan"
    )
    certifications: Mapped[list["Certification"]] = relationship(
        back_populates="career_profile", cascade="all, delete-orphan"
    )
    job_preference: Mapped["JobPreference | None"] = relationship(
        back_populates="career_profile", uselist=False, cascade="all, delete-orphan"
    )


class Resume(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "resumes"
    __table_args__ = (Index("ix_resumes_user_created", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_format: Mapped[str] = mapped_column(String(16), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    extracted_json: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    user: Mapped["User"] = relationship(back_populates="resumes")
    skills: Mapped[list["ResumeSkill"]] = relationship(back_populates="resume", cascade="all, delete-orphan")


class ResumeSkill(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "resume_skills"
    __table_args__ = (
        UniqueConstraint("career_profile_id", "normalized_name", name="uq_profile_skill_name"),
        Index("ix_resume_skills_profile_id", "career_profile_id"),
    )

    career_profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_profiles.id", ondelete="CASCADE"), nullable=False
    )
    resume_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(100), nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False, default="technical")

    career_profile: Mapped["CareerProfile"] = relationship(back_populates="skills")
    resume: Mapped["Resume | None"] = relationship(back_populates="skills")


class Project(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (Index("ix_projects_profile_id", "career_profile_id"),)

    career_profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_profiles.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    url: Mapped[str] = mapped_column(String(500), nullable=False, default="")

    career_profile: Mapped["CareerProfile"] = relationship(back_populates="projects")


class Certification(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "certifications"
    __table_args__ = (Index("ix_certifications_profile_id", "career_profile_id"),)

    career_profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_profiles.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    issuer: Mapped[str] = mapped_column(String(160), nullable=False)
    year: Mapped[str] = mapped_column(String(16), nullable=False)

    career_profile: Mapped["CareerProfile"] = relationship(back_populates="certifications")


class JobPreference(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "job_preferences"

    career_profile_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_profiles.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    roles: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    locations: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    employment_types: Mapped[list[str]] = mapped_column(JSONType, nullable=False, default=list)
    salary_note: Mapped[str] = mapped_column(String(120), nullable=False, default="")

    career_profile: Mapped["CareerProfile"] = relationship(back_populates="job_preference")
