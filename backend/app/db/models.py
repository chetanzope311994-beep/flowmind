"""
SQLAlchemy ORM models for FlowMind.

Kept in one file for simplicity; split by domain if the schema grows large.
"""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    Float,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


def now_utc():
    return datetime.now(timezone.utc)


# ── Users ─────────────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    email      = Column(String(255), unique=True, index=True, nullable=False)
    full_name  = Column(String(255), nullable=False)
    hashed_pw  = Column(String(255), nullable=False)
    is_active  = Column(Boolean, default=True)
    is_admin   = Column(Boolean, default=False)
    plan       = Column(String(50), default="free")  # free | pro | enterprise
    created_at = Column(DateTime(timezone=True), default=now_utc)

    workflows  = relationship("Workflow", back_populates="owner", cascade="all, delete-orphan")
    documents  = relationship("Document", back_populates="owner", cascade="all, delete-orphan")
    api_keys   = relationship("ApiKey", back_populates="owner", cascade="all, delete-orphan")
    usage_logs = relationship("UsageLog", back_populates="user", cascade="all, delete-orphan")


# ── Workflows ─────────────────────────────────────────────────────────────────

class WorkflowStatus(str, enum.Enum):
    draft   = "draft"
    active  = "active"
    paused  = "paused"
    archived= "archived"


class Workflow(Base):
    __tablename__ = "workflows"

    id          = Column(Integer, primary_key=True, index=True)
    owner_id    = Column(Integer, ForeignKey("users.id"), nullable=False)
    name        = Column(String(255), nullable=False)
    description = Column(Text, default="")
    status      = Column(Enum(WorkflowStatus), default=WorkflowStatus.draft)
    # JSON definition: { trigger, steps, variables }
    definition  = Column(JSON, nullable=False, default=dict)
    trigger_type= Column(String(100), default="manual")  # manual | schedule | webhook
    trigger_config = Column(JSON, default=dict)
    created_at  = Column(DateTime(timezone=True), default=now_utc)
    updated_at  = Column(DateTime(timezone=True), default=now_utc, onupdate=now_utc)

    owner       = relationship("User", back_populates="workflows")
    runs        = relationship("WorkflowRun", back_populates="workflow", cascade="all, delete-orphan")


class RunStatus(str, enum.Enum):
    pending   = "pending"
    running   = "running"
    completed = "completed"
    failed    = "failed"
    cancelled = "cancelled"


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id          = Column(Integer, primary_key=True, index=True)
    workflow_id = Column(Integer, ForeignKey("workflows.id"), nullable=False)
    celery_task_id = Column(String(255), nullable=True)
    status      = Column(Enum(RunStatus), default=RunStatus.pending)
    input_data  = Column(JSON, default=dict)
    output_data = Column(JSON, default=dict)
    logs        = Column(JSON, default=list)  # list of step-level log entries
    error       = Column(Text, nullable=True)
    started_at  = Column(DateTime(timezone=True), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    created_at  = Column(DateTime(timezone=True), default=now_utc)

    workflow    = relationship("Workflow", back_populates="runs")


# ── Documents ─────────────────────────────────────────────────────────────────

class DocStatus(str, enum.Enum):
    pending    = "pending"
    processing = "processing"
    done       = "done"
    error      = "error"


class Document(Base):
    __tablename__ = "documents"

    id           = Column(Integer, primary_key=True, index=True)
    owner_id     = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename     = Column(String(500), nullable=False)
    file_type    = Column(String(50), nullable=False)   # pdf | csv | txt | docx
    file_path    = Column(String(1000), nullable=False)
    file_size    = Column(Integer, default=0)
    status       = Column(Enum(DocStatus), default=DocStatus.pending)
    extracted_text = Column(Text, nullable=True)
    summary      = Column(Text, nullable=True)
    classification = Column(String(255), nullable=True)
    meta     = Column(JSON, default=dict)
    created_at   = Column(DateTime(timezone=True), default=now_utc)
    processed_at = Column(DateTime(timezone=True), nullable=True)

    owner        = relationship("User", back_populates="documents")


# ── API Keys ──────────────────────────────────────────────────────────────────

class ApiKey(Base):
    __tablename__ = "api_keys"

    id         = Column(Integer, primary_key=True, index=True)
    owner_id   = Column(Integer, ForeignKey("users.id"), nullable=False)
    name       = Column(String(255), nullable=False)
    key_prefix = Column(String(10), nullable=False)   # first 8 chars for display
    hashed_key = Column(String(255), nullable=False)
    is_active  = Column(Boolean, default=True)
    last_used  = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=now_utc)

    owner      = relationship("User", back_populates="api_keys")


# ── Usage Tracking ────────────────────────────────────────────────────────────

class UsageLog(Base):
    __tablename__ = "usage_logs"

    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=False)
    action      = Column(String(100), nullable=False)   # workflow_run | doc_process | agent_call
    tokens_used = Column(Integer, default=0)
    cost_usd    = Column(Float, default=0.0)
    meta    = Column(JSON, default=dict)
    created_at  = Column(DateTime(timezone=True), default=now_utc)

    user        = relationship("User", back_populates="usage_logs")


# ── Webhooks ──────────────────────────────────────────────────────────────────

class WebhookEndpoint(Base):
    __tablename__ = "webhook_endpoints"

    id          = Column(Integer, primary_key=True, index=True)
    owner_id    = Column(Integer, ForeignKey("users.id"), nullable=False)
    workflow_id = Column(Integer, ForeignKey("workflows.id"), nullable=True)
    name        = Column(String(255), nullable=False)
    secret      = Column(String(255), nullable=False)
    is_active   = Column(Boolean, default=True)
    created_at  = Column(DateTime(timezone=True), default=now_utc)
