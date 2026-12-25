"""
Handles extraction, summarization, and classification of uploaded files.
Supports: PDF, CSV, TXT, DOCX
"""

import csv
import io
import os
import structlog
from pathlib import Path
from typing import Optional

import chardet

from app.services.llm import complete
from app.core.config import settings

logger = structlog.get_logger(__name__)

CLASSIFICATION_CATEGORIES = [
    "invoice", "contract", "report", "resume", "email",
    "technical_document", "legal", "financial", "other"
]


def detect_file_type(filename: str) -> str:
    ext = Path(filename).suffix.lower().lstrip(".")
    mapping = {
        "pdf": "pdf",
        "csv": "csv",
        "txt": "txt",
        "docx": "docx",
        "doc": "docx",
        "xlsx": "csv",   # treat as tabular
        "xls": "csv",
    }
    return mapping.get(ext, "txt")


def extract_text_from_file(file_path: str, file_type: str) -> str:
    """Synchronous extraction — called from Celery task."""
    if file_type == "pdf":
        return _extract_pdf(file_path)
    elif file_type == "csv":
        return _extract_csv(file_path)
    elif file_type == "docx":
        return _extract_docx(file_path)
    else:
        return _extract_plain(file_path)


def _extract_pdf(path: str) -> str:
    try:
        import pdfplumber
        pages = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages[:30]:   # cap at 30 pages
                text = page.extract_text()
                if text:
                    pages.append(text)
        return "\n\n".join(pages)
    except Exception as e:
        logger.error("PDF extraction failed", path=path, error=str(e))
        # Fallback to PyPDF2
        try:
            import PyPDF2
            text_parts = []
            with open(path, "rb") as f:
                reader = PyPDF2.PdfReader(f)
                for page in reader.pages[:30]:
                    text_parts.append(page.extract_text() or "")
            return "\n\n".join(text_parts)
        except Exception as e2:
            logger.error("PyPDF2 fallback failed", error=str(e2))
            return ""


def _extract_csv(path: str) -> str:
    with open(path, "rb") as raw:
        detected = chardet.detect(raw.read(10_000))
    encoding = detected.get("encoding") or "utf-8"

    rows = []
    with open(path, encoding=encoding, errors="replace") as f:
        reader = csv.reader(f)
        for i, row in enumerate(reader):
            if i > 500:
                rows.append("... (truncated at 500 rows)")
                break
            rows.append(", ".join(row))
    return "\n".join(rows)


def _extract_docx(path: str) -> str:
    try:
        from docx import Document
        doc = Document(path)
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    except Exception as e:
        logger.error("DOCX extraction failed", error=str(e))
        return ""


def _extract_plain(path: str) -> str:
    with open(path, "rb") as raw:
        detected = chardet.detect(raw.read(10_000))
    encoding = detected.get("encoding") or "utf-8"
    with open(path, encoding=encoding, errors="replace") as f:
        return f.read(100_000)   # 100 KB cap


async def summarize_document(text: str, instructions: Optional[str] = None) -> str:
    system = (
        "You are a document analysis assistant. "
        "Provide clear, structured summaries with key points, entities, and dates where relevant."
    )
    user_prompt = instructions or "Please summarize this document concisely."
    full_prompt = f"{user_prompt}\n\n---\n{text[:12000]}"

    resp = await complete(
        messages=[{"role": "user", "content": full_prompt}],
        system=system,
        max_tokens=1024,
    )
    return resp.content


async def classify_document(text: str) -> str:
    prompt = (
        f"Classify this document into ONE of these categories: {CLASSIFICATION_CATEGORIES}.\n"
        "Respond with JSON only: {\"category\": \"...\", \"confidence\": 0.0-1.0, \"reason\": \"...\"}\n\n"
        f"Document excerpt:\n{text[:3000]}"
    )
    resp = await complete(
        messages=[{"role": "user", "content": prompt}],
        system="Respond ONLY with valid JSON. No markdown.",
        max_tokens=256,
        temperature=0.1,
    )
    import json, re
    try:
        cleaned = re.sub(r"```json|```", "", resp.content).strip()
        data = json.loads(cleaned)
        return data.get("category", "other")
    except Exception:
        return "other"
