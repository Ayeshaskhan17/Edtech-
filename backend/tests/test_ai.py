import os
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.ai.router import _limit, _student, _admin_scope
from app.ai.schemas import SkillResult, EvaluationResult
from app.ai.service import GeminiService


def test_gemini_configuration_is_required(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    with pytest.raises(RuntimeError, match="GEMINI_API_KEY and GEMINI_MODEL"):
        GeminiService()


@pytest.mark.anyio
async def test_gemini_structured_response_is_validated():
    class Models:
        async def generate_content(self, **_kwargs):
            return SimpleNamespace(parsed={"skills": [], "missing_evidence": [], "recommendations": []})
    fake = SimpleNamespace(aio=SimpleNamespace(models=Models()))
    service = GeminiService("synthetic-test-key", "synthetic-model", client=fake)
    result = await service.generate("prompt", {}, SkillResult)
    assert result == SkillResult(skills=[], missing_evidence=[], recommendations=[])


@pytest.mark.anyio
async def test_gemini_rejects_invalid_response():
    class Models:
        async def generate_content(self, **_kwargs):
            return SimpleNamespace(parsed={"score": 180, "feedback": "test", "weak_topics": []})
    fake = SimpleNamespace(aio=SimpleNamespace(models=Models()))
    service = GeminiService("synthetic-test-key", "synthetic-model", client=fake)
    with pytest.raises(HTTPException) as error:
        await service.generate("prompt", {}, EvaluationResult)
    assert error.value.status_code == 502


def test_request_rate_limit_is_enforced():
    _limit("test-ai-rate-limit")
    from app.ai import router
    router._hits["test-ai-rate-limit"].extend([__import__("time").monotonic()] * 20)
    with pytest.raises(HTTPException) as error:
        _limit("test-ai-rate-limit")
    assert error.value.status_code == 429


@pytest.mark.anyio
async def test_student_route_requires_linked_student(monkeypatch):
    import app.main as main
    async def verified(*_args): return {"id": "user-test", "email": ""}
    monkeypatch.setattr(main, "_supabase_user", verified)
    class Students:
        async def find_first(self, where):
            assert where == {"userId": "user-test"}
            return None
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(prisma=SimpleNamespace(student=Students()))))
    with pytest.raises(HTTPException) as error:
        await _student(request, "Bearer synthetic")
    assert error.value.status_code == 403


@pytest.mark.anyio
async def test_admin_scope_excludes_unassociated_tenants(monkeypatch):
    import app.main as main
    async def verified(*_args): return {"id": "admin-test", "email": ""}
    monkeypatch.setattr(main, "_supabase_user", verified)
    class CollegeMemberships:
        async def find_many(self, where):
            assert where["userId"] == "admin-test"
            return []
    class UniversityMemberships:
        async def find_many(self, where):
            assert where["userId"] == "admin-test"
            return [SimpleNamespace(universityId="university-a")]
    class Colleges:
        async def find_many(self, where):
            assert where["universityId"] == {"in": ["university-a"]}
            return [SimpleNamespace(id="college-a")]
    db = SimpleNamespace(collegemembership=CollegeMemberships(), universitymembership=UniversityMemberships(), college=Colleges())
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(prisma=db)))
    result = await _admin_scope(request, "Bearer synthetic", None)
    assert result["college_ids"] == ["college-a"]
