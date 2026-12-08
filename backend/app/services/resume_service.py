import hashlib
import io
import uuid
from pathlib import Path
from typing import Literal
from docx import Document
from fastapi import UploadFile, status
from pypdf import PdfReader
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_engine.resume.extractor import ExtractedResumeData, extract_resume_structured
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.profile import Certification, Project, Resume, ResumeSkill
from app.models.user import User
from app.repositories.profile_repository import ProfileRepository
from app.schemas.profile import ResumeConfirmRequest, ResumeVersionResponse

ALLOWED_FORMATS: dict[str, Literal["pdf", "docx"]] = {
    ".pdf": "pdf",
    ".docx": "docx",
}


def _extract_pdf_text(content: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(content))
        pages = [page.extract_text() or "" for page in reader.pages[:25]]
        return "\n".join(pages).strip()
    except Exception as exc:
        raise AppError("Uploaded PDF could not be parsed.", status.HTTP_400_BAD_REQUEST, "invalid_pdf") from exc


def _extract_docx_text(content: bytes) -> str:
    try:
        doc = Document(io.BytesIO(content))
        parts = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n".join(parts).strip()
    except Exception as exc:
        raise AppError("Uploaded DOCX could not be parsed.", status.HTTP_400_BAD_REQUEST, "invalid_docx") from exc


def _to_resume_response(resume: Resume) -> ResumeVersionResponse:
    extraction = ExtractedResumeData(**resume.extracted_json) if resume.extracted_json else None
    fmt: Literal["pdf", "docx"] = "docx" if resume.file_format == "docx" else "pdf"
    return ResumeVersionResponse(
        id=resume.id,
        fileName=resume.file_name,
        format=fmt,
        sizeBytes=resume.size_bytes,
        versionNumber=resume.version_number,
        isConfirmed=resume.is_confirmed,
        addedAt=resume.created_at,
        extraction=extraction,
    )


class ResumeService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = ProfileRepository(db)

    async def list_resumes(self, user: User) -> list[ResumeVersionResponse]:
        resumes = await self.repo.list_resumes(user.id)
        return [_to_resume_response(item) for item in resumes]

    async def upload_resume(self, user: User, file: UploadFile) -> ResumeVersionResponse:
        settings = get_settings()
        safe_display_name = (file.filename or "").replace("\\", "/").split("/")[-1].strip()
        if not safe_display_name:
            raise AppError("A file name is required.", status.HTTP_400_BAD_REQUEST, "invalid_filename")

        ext = Path(safe_display_name).suffix.lower()
        fmt = ALLOWED_FORMATS.get(ext)
        if fmt is None:
            raise AppError("Only PDF and DOCX files are supported.", status.HTTP_400_BAD_REQUEST, "unsupported_format")

        content = await file.read(settings.max_upload_bytes + 1)
        if len(content) == 0:
            raise AppError("Uploaded file is empty.", status.HTTP_400_BAD_REQUEST, "empty_file")
        if len(content) > settings.max_upload_bytes:
            raise AppError("Uploaded file exceeds the 5 MB limit.", status.HTTP_413_CONTENT_TOO_LARGE, "file_too_large")

        if fmt == "pdf" and not content.startswith(b"%PDF-"):
            raise AppError("File content does not match PDF signature.", status.HTTP_400_BAD_REQUEST, "invalid_signature")
        if fmt == "docx" and not content.startswith(b"PK\x03\x04"):
            raise AppError("File content does not match DOCX signature.", status.HTTP_400_BAD_REQUEST, "invalid_signature")

        raw_text = _extract_pdf_text(content) if fmt == "pdf" else _extract_docx_text(content)
        extracted = await extract_resume_structured(raw_text)

        base_dir = Path(settings.upload_dir).resolve()
        user_dir = (base_dir / str(user.id)).resolve()
        if not user_dir.is_relative_to(base_dir):
            raise AppError("Invalid storage path.", status.HTTP_400_BAD_REQUEST, "invalid_path")
        user_dir.mkdir(parents=True, exist_ok=True)

        stored_file = (user_dir / f"{uuid.uuid4()}.{fmt}").resolve()
        if not stored_file.is_relative_to(user_dir):
            raise AppError("Invalid storage path.", status.HTTP_400_BAD_REQUEST, "invalid_path")
        stored_file.write_bytes(content)

        version_number = await self.repo.next_resume_version(user.id)
        resume = Resume(
            user_id=user.id,
            file_name=safe_display_name[:255],
            stored_path=str(stored_file),
            file_format=fmt,
            size_bytes=len(content),
            sha256_hash=hashlib.sha256(content).hexdigest(),
            raw_text=raw_text,
            extracted_json=extracted.model_dump(),
            is_confirmed=False,
            version_number=version_number,
        )
        self.db.add(resume)
        await self.repo.log_activity(user.id, "resume.upload", f"Uploaded resume {safe_display_name}")
        await self.db.commit()
        await self.db.refresh(resume)
        return _to_resume_response(resume)

    async def confirm_resume(
        self, user: User, resume_id: uuid.UUID, payload: ResumeConfirmRequest
    ) -> ResumeVersionResponse:
        resume = await self.repo.get_resume_for_user(resume_id, user.id)
        if resume is None:
            raise AppError("Resume not found.", status.HTTP_404_NOT_FOUND, "resume_not_found")

        resume.extracted_json = payload.extraction.model_dump()
        resume.is_confirmed = True

        if payload.apply_to_profile:
            profile = await self.repo.get_profile_by_user_id(user.id)
            if profile is not None:
                existing_skills = {s.normalized_name for s in profile.skills}
                for skill in payload.extraction.skills:
                    cleaned = skill.strip()
                    norm = cleaned.lower()
                    if cleaned and norm not in existing_skills:
                        existing_skills.add(norm)
                        self.db.add(
                            ResumeSkill(
                                career_profile_id=profile.id,
                                resume_id=resume.id,
                                name=cleaned,
                                normalized_name=norm,
                            )
                        )
                for proj in payload.extraction.projects:
                    if proj.name.strip():
                        self.db.add(
                            Project(
                                career_profile_id=profile.id,
                                name=proj.name.strip()[:160],
                                summary=proj.summary.strip(),
                                url="",
                            )
                        )
                for cert in payload.extraction.certifications:
                    if cert.name.strip() and cert.issuer.strip():
                        self.db.add(
                            Certification(
                                career_profile_id=profile.id,
                                name=cert.name.strip()[:160],
                                issuer=cert.issuer.strip()[:160],
                                year=(cert.year.strip() or "2026")[:16],
                            )
                        )

        await self.repo.log_activity(user.id, "resume.confirm", f"Confirmed extracted data for {resume.file_name}")
        await self.db.commit()
        await self.db.refresh(resume)
        return _to_resume_response(resume)

    async def delete_resume(self, user: User, resume_id: uuid.UUID) -> None:
        resume = await self.repo.get_resume_for_user(resume_id, user.id)
        if resume is None:
            raise AppError("Resume not found.", status.HTTP_404_NOT_FOUND, "resume_not_found")

        stored = Path(resume.stored_path)
        if stored.exists() and stored.is_file():
            stored.unlink(missing_ok=True)

        await self.db.delete(resume)
        await self.repo.log_activity(user.id, "resume.delete", f"Deleted resume {resume.file_name}")
        await self.db.commit()
