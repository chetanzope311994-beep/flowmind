from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.db.models import User, Workflow, WorkflowRun, RunStatus
from app.schemas.workflow import (
    WorkflowCreate,
    WorkflowRead,
    WorkflowRunCreate,
    WorkflowRunRead,
    WorkflowUpdate,
)
from app.tasks.celery_app import execute_workflow_task

router = APIRouter()


def _assert_owns(workflow: Workflow, user: User):
    if workflow.owner_id != user.id and not user.is_admin:
        raise HTTPException(status_code=403, detail="Not your workflow")


# ── CRUD ──────────────────────────────────────────────────────────────────────

@router.get("/", response_model=List[WorkflowRead])
async def list_workflows(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Workflow)
        .where(Workflow.owner_id == current_user.id)
        .order_by(Workflow.updated_at.desc())
        .offset(skip)
        .limit(limit)
    )
    return result.scalars().all()


@router.post("/", response_model=WorkflowRead, status_code=201)
async def create_workflow(
    payload: WorkflowCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = Workflow(owner_id=current_user.id, **payload.model_dump())
    db.add(wf)
    await db.flush()
    await db.refresh(wf)
    return wf


@router.get("/{workflow_id}", response_model=WorkflowRead)
async def get_workflow(
    workflow_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = await db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    _assert_owns(wf, current_user)
    return wf


@router.patch("/{workflow_id}", response_model=WorkflowRead)
async def update_workflow(
    workflow_id: int,
    payload: WorkflowUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = await db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    _assert_owns(wf, current_user)

    for field, val in payload.model_dump(exclude_none=True).items():
        setattr(wf, field, val)
    await db.flush()
    await db.refresh(wf)
    return wf


@router.delete("/{workflow_id}", status_code=204)
async def delete_workflow(
    workflow_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = await db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    _assert_owns(wf, current_user)
    await db.delete(wf)


# ── Runs ──────────────────────────────────────────────────────────────────────

@router.post("/{workflow_id}/run", response_model=WorkflowRunRead, status_code=202)
async def trigger_run(
    workflow_id: int,
    payload: WorkflowRunCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = await db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    _assert_owns(wf, current_user)

    run = WorkflowRun(
        workflow_id=wf.id,
        status=RunStatus.pending,
        input_data=payload.input_data,
    )
    db.add(run)
    await db.flush()
    await db.refresh(run)

    # Dispatch to Celery
    task = execute_workflow_task.delay(run.id, wf.id, payload.input_data)
    run.celery_task_id = task.id
    await db.flush()

    return run


@router.get("/{workflow_id}/runs", response_model=List[WorkflowRunRead])
async def list_runs(
    workflow_id: int,
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    wf = await db.get(Workflow, workflow_id)
    if not wf:
        raise HTTPException(404, "Workflow not found")
    _assert_owns(wf, current_user)

    result = await db.execute(
        select(WorkflowRun)
        .where(WorkflowRun.workflow_id == workflow_id)
        .order_by(WorkflowRun.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    return result.scalars().all()


@router.get("/{workflow_id}/runs/{run_id}", response_model=WorkflowRunRead)
async def get_run(
    workflow_id: int,
    run_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    run = await db.get(WorkflowRun, run_id)
    if not run or run.workflow_id != workflow_id:
        raise HTTPException(404, "Run not found")
    wf = await db.get(Workflow, workflow_id)
    _assert_owns(wf, current_user)
    return run
