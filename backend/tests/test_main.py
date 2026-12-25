"""
Integration + unit tests for FlowMind backend.
Run: pytest tests/ -v
"""

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.security import create_access_token, hash_password, verify_password


# ── Security unit tests ───────────────────────────────────────────────────────

class TestSecurity:
    def test_password_hashing_roundtrip(self):
        plain = "SuperSecret123"
        hashed = hash_password(plain)
        assert hashed != plain
        assert verify_password(plain, hashed)
        assert not verify_password("wrong", hashed)

    def test_access_token_contains_subject(self):
        from app.core.security import decode_token
        token = create_access_token("42")
        payload = decode_token(token)
        assert payload["sub"] == "42"
        assert payload["type"] == "access"

    def test_expired_token_raises(self):
        from jose import JWTError
        from datetime import timedelta
        from app.core.security import decode_token
        import time

        # Create a token that expired immediately
        from datetime import datetime, timezone
        from jose import jwt
        from app.core.config import settings

        payload = {
            "sub": "1",
            "exp": datetime.now(timezone.utc) - timedelta(seconds=1),
            "type": "access",
        }
        token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        with pytest.raises(JWTError):
            decode_token(token)


# ── API integration tests ─────────────────────────────────────────────────────

@pytest.mark.asyncio
class TestAuthRoutes:
    async def test_health_check(self):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.get("/health")
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"

    async def test_register_and_login(self):
        """Full register → login → /me flow (requires live DB; skip in CI without DB)."""
        pytest.skip("Requires live PostgreSQL — run with docker-compose up first")


# ── Document processor unit tests ────────────────────────────────────────────

class TestDocumentProcessor:
    def test_detect_file_type(self):
        from app.services.document_processor import detect_file_type
        assert detect_file_type("report.pdf") == "pdf"
        assert detect_file_type("data.CSV") == "csv"
        assert detect_file_type("notes.txt") == "txt"
        assert detect_file_type("contract.docx") == "docx"
        assert detect_file_type("unknown.xyz") == "txt"   # fallback

    def test_csv_extraction(self, tmp_path):
        from app.services.document_processor import _extract_csv
        csv_file = tmp_path / "test.csv"
        csv_file.write_text("name,age,city\nAlice,30,NYC\nBob,25,LA\n")
        result = _extract_csv(str(csv_file))
        assert "Alice" in result
        assert "Bob" in result
        assert "city" in result

    def test_plain_text_extraction(self, tmp_path):
        from app.services.document_processor import _extract_plain
        txt_file = tmp_path / "test.txt"
        txt_file.write_text("Hello, FlowMind!")
        result = _extract_plain(str(txt_file))
        assert "Hello, FlowMind!" in result


# ── Agent unit tests ──────────────────────────────────────────────────────────

@pytest.mark.asyncio
class TestPlannerOutput:
    async def test_plan_is_list(self, monkeypatch):
        """Monkeypatch LLM so tests run without an API key."""
        import app.services.llm as llm_module
        from app.services.llm import LLMResponse

        async def mock_complete(*args, **kwargs):
            return LLMResponse(
                content='[{"step":1,"action":"summarize_text","description":"Summarize","params":{}}]'
            )

        monkeypatch.setattr(llm_module, "complete", mock_complete)

        from app.agents.executor import PlannerAgent
        planner = PlannerAgent()
        plan = await planner.plan("Summarize a document", {})
        assert isinstance(plan, list)
        assert plan[0]["step"] == 1

    async def test_planner_handles_bad_json(self, monkeypatch):
        """If the LLM returns non-JSON, the planner should still return a list."""
        import app.services.llm as llm_module
        from app.services.llm import LLMResponse

        async def mock_complete(*args, **kwargs):
            return LLMResponse(content="I cannot produce a plan.")

        monkeypatch.setattr(llm_module, "complete", mock_complete)

        from app.agents.executor import PlannerAgent
        planner = PlannerAgent()
        plan = await planner.plan("Do something", {})
        assert isinstance(plan, list)
        assert len(plan) >= 1
