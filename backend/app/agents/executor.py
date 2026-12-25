"""
Three-agent pipeline:
  PlannerAgent  – breaks a goal into ordered steps
  ToolAgent     – knows how to call external tools / REST APIs
  ExecutorAgent – drives the plan, calls ToolAgent per step, returns final output
"""

import json
import re
import httpx
import structlog
from typing import Any, Dict, List, Optional

from app.services.llm import complete, LLMResponse

logger = structlog.get_logger(__name__)

# ── Tool definitions ──────────────────────────────────────────────────────────

AVAILABLE_TOOLS = {
    "http_get": "Make a GET request to a URL and return the response body.",
    "http_post": "Make a POST request to a URL with a JSON body.",
    "summarize_text": "Summarize a block of text using AI.",
    "extract_json": "Extract structured JSON from a block of text.",
    "classify_text": "Classify text into one of the provided categories.",
    "search_web": "Search the web for a query (returns mock for now).",
}


# ── Planner Agent ─────────────────────────────────────────────────────────────

class PlannerAgent:
    """Takes a high-level goal + context and returns a step-by-step plan."""

    SYSTEM = (
        "You are a workflow planning agent. Given a goal and context, "
        "produce a JSON array of steps. Each step has: "
        '{"step": <int>, "action": "<tool_name>", "description": "<what to do>", "params": {<tool params>}}. '
        "Available tools: " + ", ".join(AVAILABLE_TOOLS.keys()) + ". "
        "Respond ONLY with valid JSON, no markdown fences."
    )

    async def plan(self, goal: str, context: Dict[str, Any]) -> List[Dict[str, Any]]:
        prompt = f"Goal: {goal}\nContext: {json.dumps(context, indent=2)}"
        resp = await complete(
            messages=[{"role": "user", "content": prompt}],
            system=self.SYSTEM,
            max_tokens=1024,
            temperature=0.2,
        )
        try:
            steps = json.loads(resp.content)
            if not isinstance(steps, list):
                raise ValueError("Expected a JSON array")
            logger.info("Planner produced plan", steps=len(steps))
            return steps
        except (json.JSONDecodeError, ValueError) as e:
            logger.warning("Planner returned invalid JSON, wrapping raw text", error=str(e))
            return [{"step": 1, "action": "summarize_text", "description": resp.content, "params": {}}]


# ── Tool Agent ────────────────────────────────────────────────────────────────

class ToolAgent:
    """Executes a single tool call and returns its output."""

    async def run(self, action: str, params: Dict[str, Any], context: Dict[str, Any]) -> Any:
        if action == "http_get":
            return await self._http_get(params)
        elif action == "http_post":
            return await self._http_post(params)
        elif action == "summarize_text":
            return await self._summarize(params, context)
        elif action == "extract_json":
            return await self._extract_json(params)
        elif action == "classify_text":
            return await self._classify(params)
        elif action == "search_web":
            return {"results": [f"Mock result for: {params.get('query', '')}"][:3]}
        else:
            raise ValueError(f"Unknown tool: {action}")

    async def _http_get(self, params: dict) -> dict:
        url = params.get("url", "")
        headers = params.get("headers", {})
        timeout = params.get("timeout", 15)
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.get(url, headers=headers)
            return {"status": r.status_code, "body": r.text[:4000]}

    async def _http_post(self, params: dict) -> dict:
        url = params.get("url", "")
        body = params.get("body", {})
        headers = params.get("headers", {})
        timeout = params.get("timeout", 15)
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.post(url, json=body, headers=headers)
            return {"status": r.status_code, "body": r.text[:4000]}

    async def _summarize(self, params: dict, context: dict) -> str:
        text = params.get("text") or context.get("document_text", "")
        instructions = params.get("instructions", "Provide a concise summary.")
        resp = await complete(
            messages=[{"role": "user", "content": f"{instructions}\n\n---\n{text[:8000]}"}],
            max_tokens=512,
        )
        return resp.content

    async def _extract_json(self, params: dict) -> dict:
        text = params.get("text", "")
        schema_hint = params.get("schema", "")
        prompt = f"Extract structured JSON from this text. Schema hint: {schema_hint}\n\nText:\n{text[:6000]}"
        resp = await complete(
            messages=[{"role": "user", "content": prompt}],
            system="Return ONLY valid JSON. No markdown. No explanation.",
            max_tokens=1024,
        )
        try:
            cleaned = re.sub(r"```json|```", "", resp.content).strip()
            return json.loads(cleaned)
        except json.JSONDecodeError:
            return {"raw": resp.content}

    async def _classify(self, params: dict) -> dict:
        text = params.get("text", "")
        categories = params.get("categories", [])
        prompt = (
            f"Classify the following text into one of these categories: {categories}.\n"
            f"Respond with JSON: {{\"category\": \"...\", \"confidence\": 0.0-1.0}}\n\n{text[:4000]}"
        )
        resp = await complete(
            messages=[{"role": "user", "content": prompt}],
            system="Respond ONLY with valid JSON.",
            max_tokens=128,
        )
        try:
            cleaned = re.sub(r"```json|```", "", resp.content).strip()
            return json.loads(cleaned)
        except json.JSONDecodeError:
            return {"category": "unknown", "confidence": 0.0}


# ── Executor Agent ────────────────────────────────────────────────────────────

class ExecutorAgent:
    """Orchestrates the plan produced by PlannerAgent."""

    def __init__(self):
        self.planner = PlannerAgent()
        self.tool_agent = ToolAgent()

    async def execute(
        self,
        goal: str,
        context: Dict[str, Any],
        provided_plan: Optional[List[Dict]] = None,
    ) -> Dict[str, Any]:
        plan = provided_plan or await self.planner.plan(goal, context)
        run_context = dict(context)
        step_results = []
        error_count = 0

        for step in plan:
            step_num = step.get("step", "?")
            action = step.get("action", "")
            description = step.get("description", "")
            params = step.get("params", {})

            logger.info("Executing step", step=step_num, action=action)
            try:
                result = await self.tool_agent.run(action, params, run_context)
                step_results.append({
                    "step": step_num,
                    "action": action,
                    "description": description,
                    "status": "success",
                    "output": result,
                })
                # Surface results back into the shared context
                run_context[f"step_{step_num}_result"] = result
            except Exception as e:
                error_count += 1
                logger.error("Step failed", step=step_num, action=action, error=str(e))
                step_results.append({
                    "step": step_num,
                    "action": action,
                    "description": description,
                    "status": "error",
                    "error": str(e),
                })

        # Ask the LLM to synthesize a final answer from all step outputs
        summary_resp = await complete(
            messages=[{
                "role": "user",
                "content": (
                    f"Original goal: {goal}\n\n"
                    f"Step results:\n{json.dumps(step_results, indent=2)}\n\n"
                    "Please provide a concise final answer or report based on these results."
                )
            }],
            max_tokens=1024,
        )

        return {
            "goal": goal,
            "plan": plan,
            "step_results": step_results,
            "final_answer": summary_resp.content,
            "errors": error_count,
        }
