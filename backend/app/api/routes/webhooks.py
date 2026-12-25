import hashlib
import hmac
import json
from typing import List

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.db.models import User, WebhookEndpoint, Workflow, WorkflowRun, RunStatus
from app.tasks.celery_app import execute_workflow_task

router = APIRouter()
logger = structlog.get_logger(__name__)


class WebhookCreate(BaseModel):
    name: str
    workflow_id: int


class WebhookRead(BaseModel):
    id: int
    name: str
    workflow_id: int | None
    is_active: bool

    model_config = {"from_attributes": True}


@router.post("/", response_model=WebhookRead, status_code=201)
async def create_webhook(
    payload: WebhookCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    import secrets
    wf = await db.get(Workflow, payload.workflow_id)
    if not wf or wf.owner_id != current_user.id:
        raise HTTPException(404, "Workflow not found")

    endpoint = WebhookEndpoint(
        owner_id=current_user.id,
        workflow_id=payload.workflow_id,
        name=payload.name,
        secret=secrets.token_hex(32),
    )
    db.add(endpoint)
    await db.flush()
    await db.refresh(endpoint)
    return endpoint


@router.get("/", response_model=List[WebhookRead])
async def list_webhooks(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(WebhookEndpoint).where(WebhookEndpoint.owner_id == current_user.id)
    )
    return result.scalars().all()


@router.delete("/{webhook_id}", status_code=204)
async def delete_webhook(
    webhook_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wh = await db.get(WebhookEndpoint, webhook_id)
    if not wh or wh.owner_id != current_user.id:
        raise HTTPException(404, "Webhook not found")
    await db.delete(wh)


# ── Inbound webhook receiver ─────────────────────────────────────────────────

@router.post("/receive/{webhook_id}")
async def receive_webhook(
    webhook_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    External services POST here to trigger a workflow.
    Validates HMAC signature in X-FlowMind-Signature header.
    """
    wh = await db.get(WebhookEndpoint, webhook_id)
    if not wh or not wh.is_active:
        raise HTTPException(404, "Webhook not found or inactive")

    body = await request.body()

    # HMAC validation
    sig_header = request.headers.get("X-FlowMind-Signature", "")
    expected = "sha256=" + hmac.new(
        wh.secret.encode(), body, hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(sig_header, expected):
        logger.warning("Webhook HMAC mismatch", webhook_id=webhook_id)
        raise HTTPException(401, "Invalid signature")

    try:
        payload = json.loads(body) if body else {}
    except json.JSONDecodeError:
        payload = {"raw": body.decode(errors="replace")}

    if wh.workflow_id:
        run = WorkflowRun(
            workflow_id=wh.workflow_id,
            status=RunStatus.pending,
            input_data=payload,
        )
        db.add(run)
        await db.flush()
        task = execute_workflow_task.delay(run.id, wh.workflow_id, payload)
        run.celery_task_id = task.id
        await db.flush()
        return {"accepted": True, "run_id": run.id}

    return {"accepted": True}
