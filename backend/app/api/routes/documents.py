import os
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.db.models import Document, DocStatus, User
from app.schemas.document import DocumentRead, DocumentSummaryRequest
from app.tasks.celery_app import process_document_task

router = APIRouter()
ALLOWED_EXTENSIONS = {"pdf", "csv", "txt", "docx", "xlsx"}


def _get_extension(filename: str) -> str:
    return Path(filename).suffix.lower().lstrip(".")


@router.post("/upload", response_model=DocumentRead, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ext = _get_extension(file.filename or "")
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"File type not supported. Allowed: {ALLOWED_EXTENSIONS}")

    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(413, f"File too large (max {settings.MAX_UPLOAD_MB} MB)")

    # Persist file
    upload_dir = Path(settings.UPLOAD_DIR) / str(current_user.id)
    upload_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{uuid.uuid4()}.{ext}"
    file_path = upload_dir / unique_name
    file_path.write_bytes(content)

    from app.services.document_processor import detect_file_type
    file_type = detect_file_type(file.filename or "")

    doc = Document(
        owner_id=current_user.id,
        filename=file.filename or unique_name,
        file_type=file_type,
        file_path=str(file_path),
        file_size=len(content),
        status=DocStatus.pending,
    )
    db.add(doc)
    await db.flush()
    await db.refresh(doc)

    # Queue async processing
    process_document_task.delay(doc.id)

    return doc


@router.get("/", response_model=List[DocumentRead])
async def list_documents(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document)
        .where(Document.owner_id == current_user.id)
        .order_by(Document.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    return result.scalars().all()


@router.get("/{doc_id}", response_model=DocumentRead)
async def get_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await db.get(Document, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(404, "Document not found")
    return doc


@router.delete("/{doc_id}", status_code=204)
async def delete_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await db.get(Document, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(404, "Document not found")
    # Remove physical file
    try:
        os.remove(doc.file_path)
    except FileNotFoundError:
        pass
    await db.delete(doc)


@router.post("/{doc_id}/reprocess", response_model=DocumentRead)
async def reprocess_document(
    doc_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = await db.get(Document, doc_id)
    if not doc or doc.owner_id != current_user.id:
        raise HTTPException(404, "Document not found")

    doc.status = DocStatus.pending
    doc.summary = None
    doc.classification = None
    doc.extracted_text = None
    await db.flush()

    process_document_task.delay(doc.id)
    await db.refresh(doc)
    return doc
