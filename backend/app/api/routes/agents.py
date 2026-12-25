from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.agents.executor import ExecutorAgent, PlannerAgent, AVAILABLE_TOOLS
from app.core.deps import get_current_user
from app.db.models import User

router = APIRouter()


class AgentRunRequest(BaseModel):
    goal: str
    context: Dict[str, Any] = {}
    provided_plan: Optional[List[Dict[str, Any]]] = None


class PlanRequest(BaseModel):
    goal: str
    context: Dict[str, Any] = {}


@router.post("/run")
async def run_agent(
    payload: AgentRunRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Execute a multi-agent workflow directly (synchronous — use workflow runs
    via Celery for long-running tasks).
    """
    if not payload.goal.strip():
        raise HTTPException(400, "Goal cannot be empty")

    agent = ExecutorAgent()
    result = await agent.execute(
        goal=payload.goal,
        context=payload.context,
        provided_plan=payload.provided_plan,
    )
    return result


@router.post("/plan")
async def plan_only(
    payload: PlanRequest,
    current_user: User = Depends(get_current_user),
):
    """Return the plan the planner would create — useful for previewing before execution."""
    planner = PlannerAgent()
    plan = await planner.plan(goal=payload.goal, context=payload.context)
    return {"goal": payload.goal, "plan": plan}


@router.get("/tools")
async def list_tools(current_user: User = Depends(get_current_user)):
    return {
        "tools": [
            {"name": name, "description": desc}
            for name, desc in AVAILABLE_TOOLS.items()
        ]
    }
