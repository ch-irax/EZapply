import uuid
from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.base import Base, TimestampMixin, UUIDMixin


class Contact(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "contacts"
    __table_args__ = (Index("ix_contacts_user_company", "user_id", "company"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    company: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    public_profile_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    public_contact_info: Mapped[str | None] = mapped_column(String(320), nullable=True)
    relevance_score: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    relevance_note: Mapped[str] = mapped_column(Text, nullable=False, default="")

    sources: Mapped[list["ContactSource"]] = relationship(back_populates="contact", cascade="all, delete-orphan")
    saved_entries: Mapped[list["SavedContact"]] = relationship(back_populates="contact", cascade="all, delete-orphan")


class ContactSource(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "contact_sources"
    __table_args__ = (Index("ix_contact_sources_contact_id", "contact_id"),)

    contact_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("contacts.id", ondelete="CASCADE"), nullable=False
    )
    provider_name: Mapped[str] = mapped_column(String(80), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    contact: Mapped["Contact"] = relationship(back_populates="sources")


class SavedContact(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "saved_contacts"
    __table_args__ = (UniqueConstraint("user_id", "contact_id", name="uq_saved_contacts_user_contact"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    contact_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("contacts.id", ondelete="CASCADE"), nullable=False
    )
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    user: Mapped["User"] = relationship(back_populates="saved_contacts")
    contact: Mapped["Contact"] = relationship(back_populates="saved_entries")
