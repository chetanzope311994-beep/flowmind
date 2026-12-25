from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel

from app.db.models import DocStatus


class DocumentRead(BaseModel):
    id: int
    owner_id: int
    filename: str
    file_type: str
    file_size: int
    status: DocStatus
    extracted_text: Optional[str]
    summary: Optional[str]
    classification: Optional[str]
    metadata: Dict[str, Any]
    created_at: datetime
    processed_at: Optional[datetime]

    model_config = {"from_attributes": True}


class DocumentSummaryRequest(BaseModel):
    doc_id: int
    instructions: Optional[str] = None
