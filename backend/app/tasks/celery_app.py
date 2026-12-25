"""
Celery tasks for async workflow execution and document processing.
"""

import asyncio
import os
from datetime import datetime, timezone

import structlog
from celery import Celery

from app.core.config import settings

logger = structlog.get_logger(__name__)

celery_app = Celery(
    "flowmind",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    worker_prefetch_multiplier=1,
    task_acks_late=True,
)


def run_async(coro):
    """Run an async coroutine from a sync Celery task."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(bind=True, name="tasks.execute_workflow", max_retries=2)
def execute_workflow_task(self, run_id: int, workflow_id: int, input_data: dict):
    """Execute a workflow run asynchronously."""
    logger.info("Starting workflow task", run_id=run_id, workflow_id=workflow_id)

    async def _run():
        from sqlalchemy.ext.asyncio import AsyncSession
        from app.db.session import AsyncSessionLocal
        from app.db.models import WorkflowRun, Workflow, RunStatus, UsageLog
        from sqlalchemy import select
        from app.agents.executor import ExecutorAgent

        async with AsyncSessionLocal() as db:
            # Fetch run + workflow
            run = await db.get(WorkflowRun, run_id)
            workflow = await db.get(Workflow, workflow_id)
            if not run or not workflow:
                logger.error("Run or workflow not found", run_id=run_id)
                return

            run.status = RunStatus.running
            run.started_at = datetime.now(timezone.utc)
            await db.commit()

            try:
                agent = ExecutorAgent()
                definition = workflow.definition or {}
                goal = definition.get("goal", workflow.name)
                context = {**definition.get("variables", {}), **input_data}

                result = await agent.execute(goal=goal, context=context)

                run.status = RunStatus.completed
                run.output_data = result
                run.logs = result.get("step_results", [])
            except Exception as e:
                logger.error("Workflow execution failed", run_id=run_id, error=str(e))
                run.status = RunStatus.failed
                run.error = str(e)
            finally:
                run.finished_at = datetime.now(timezone.utc)
                await db.commit()

    run_async(_run())


@celery_app.task(bind=True, name="tasks.process_document", max_retries=2)
def process_document_task(self, doc_id: int):
    """Extract, summarize, and classify an uploaded document."""
    logger.info("Processing document", doc_id=doc_id)

    async def _process():
        from app.db.session import AsyncSessionLocal
        from app.db.models import Document, DocStatus
        from app.services.document_processor import (
            extract_text_from_file,
            summarize_document,
            classify_document,
        )

        async with AsyncSessionLocal() as db:
            doc = await db.get(Document, doc_id)
            if not doc:
                logger.error("Document not found", doc_id=doc_id)
                return

            doc.status = DocStatus.processing
            await db.commit()

            try:
                text = extract_text_from_file(doc.file_path, doc.file_type)
                doc.extracted_text = text[:100_000]  # DB cap

                summary = await summarize_document(text)
                doc.summary = summary

                classification = await classify_document(text)
                doc.classification = classification

                doc.status = DocStatus.done
                doc.processed_at = datetime.now(timezone.utc)
            except Exception as e:
                logger.error("Document processing failed", doc_id=doc_id, error=str(e))
                doc.status = DocStatus.error
                doc.meta = {"error": str(e)}

            await db.commit()

    run_async(_process())
