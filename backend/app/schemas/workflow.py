from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel

from app.db.models import RunStatus, WorkflowStatus


class WorkflowCreate(BaseModel):
    name: str
    description: str = ""
    definition: Dict[str, Any] = {}
    trigger_type: str = "manual"
    trigger_config: Dict[str, Any] = {}


class WorkflowUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    definition: Optional[Dict[str, Any]] = None
    status: Optional[WorkflowStatus] = None
    trigger_type: Optional[str] = None
    trigger_config: Optional[Dict[str, Any]] = None


class WorkflowRead(BaseModel):
    id: int
    owner_id: int
    name: str
    description: str
    status: WorkflowStatus
    definition: Dict[str, Any]
    trigger_type: str
    trigger_config: Dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class WorkflowRunCreate(BaseModel):
    input_data: Dict[str, Any] = {}


class WorkflowRunRead(BaseModel):
    id: int
    workflow_id: int
    celery_task_id: Optional[str]
    status: RunStatus
    input_data: Dict[str, Any]
    output_data: Dict[str, Any]
    logs: List[Any]
    error: Optional[str]
    started_at: Optional[datetime]
    finished_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}
