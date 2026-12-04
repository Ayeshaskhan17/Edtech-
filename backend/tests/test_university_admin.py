from types import SimpleNamespace
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import app.main as main_module
from app.main import _db, _platform_admin, _university_admin, app


@pytest.fixture(autouse=True)
def reset_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


@pytest.mark.anyio
async def test_university_admin_requires_matching_approved_university_membership(monkeypatch):
    class Memberships:
        async def find_many(self, where):
            assert where == {"userId": "admin-a", "status": "APPROVED", "role": "UNIVERSITY_ADMIN"}
            return [SimpleNamespace(universityId="uni-a")]

    db = SimpleNamespace(universitymembership=Memberships())
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(prisma=db)))
    async def verified_user(*_args): return {"id": "admin-a", "email": ""}
    monkeypatch.setattr(main_module, "_supabase_user", verified_user)

    assert await _university_admin(request, "Bearer trusted", "uni-a") == {
        "user_id": "admin-a", "university_id": "uni-a",
    }
    with pytest.raises(HTTPException) as error:
        await _university_admin(request, "Bearer trusted", "uni-b")
    assert error.value.status_code == 403


@pytest.mark.anyio
async def test_platform_role_cannot_be_assigned_by_non_platform_admin(monkeypatch):
    class Memberships:
        async def find_first(self, where):
            assert where["role"] == "PLATFORM_SUPER_ADMIN"
            return None

    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(prisma=SimpleNamespace(platformmembership=Memberships()))))
    async def verified_user(*_args): return {"id": "user-a", "email": ""}
    monkeypatch.setattr(main_module, "_supabase_user", verified_user)
    with pytest.raises(HTTPException) as error:
        await _platform_admin(request, "Bearer trusted")
    assert error.value.status_code == 403


def test_university_dashboard_aggregates_only_associated_colleges():
    class Colleges:
        async def find_many(self, where, order):
            assert where == {"universityId": "uni-a"}
            return [SimpleNamespace(id="college-a", name="College A", code="A", status="APPROVED")]

    class Students:
        async def count(self, where):
            assert where in (
                {"collegeId": {"in": ["college-a"]}},
                {"collegeId": "college-a"},
                {"departmentId": "dept-a"},
            )
            return 23

    class Departments:
        async def find_many(self, where, order):
            assert where == {"collegeId": {"in": ["college-a"]}}
            return [SimpleNamespace(id="dept-a", name="Computing", collegeId="college-a")]

        async def count(self, where): return 1

    class Memberships:
        async def count(self, where):
            assert where["collegeId"] == {"in": ["college-a"]}
            assert where["role"] == "T_AND_P_OFFICER"
            return 2

    class University:
        async def find_unique(self, where):
            assert where == {"id": "uni-a"}
            return SimpleNamespace(id="uni-a", name="University A", email=None, address=None)

    db = SimpleNamespace(college=Colleges(), university=University(), student=Students(), department=Departments(), collegemembership=Memberships())
    app.dependency_overrides[_university_admin] = lambda: {"user_id": "admin-a", "university_id": "uni-a"}
    app.dependency_overrides[_db] = lambda: db

    response = TestClient(app).get("/api/university/dashboard")
    assert response.status_code == 200
    body = response.json()
    assert body["total_colleges"] == 1
    assert body["total_students"] == 23
    assert body["total_t_and_p_officers"] == 2
    assert body["placement_rate"] is None
    assert body["college_comparison"][0]["college_id"] == "college-a"


@pytest.mark.parametrize("college_id", ["foreign-college", "standalone-college"])
def test_university_college_detail_does_not_disclose_foreign_or_standalone_college(college_id):
    class Colleges:
        async def find_first(self, where):
            assert where == {"id": college_id, "universityId": "uni-a"}
            return None

    db = SimpleNamespace(college=Colleges())
    app.dependency_overrides[_university_admin] = lambda: {"user_id": "admin-a", "university_id": "uni-a"}
    app.dependency_overrides[_db] = lambda: db

    response = TestClient(app).get(f"/api/university/colleges/{college_id}")
    assert response.status_code == 404


def test_college_registration_uses_authorized_university_and_pending_status():
    created = {}

    class Colleges:
        async def create(self, data):
            created.update(data)
            return SimpleNamespace(id=data["id"], name=data["name"], status=data["status"])

    class Audit:
        async def create(self, data): return SimpleNamespace(**data)

    db = SimpleNamespace(college=Colleges(), auditevent=Audit())
    app.dependency_overrides[_university_admin] = lambda: {"user_id": "admin-a", "university_id": "uni-a"}
    app.dependency_overrides[_db] = lambda: db

    response = TestClient(app).post("/api/university/colleges", json={
        "name": "New College", "code": "NC", "university_id": "uni-b", "status": "APPROVED",
    })
    assert response.status_code == 201
    assert created["universityId"] == "uni-a"
    assert created["status"] == "PENDING"


def test_prisma_schema_models_one_university_to_many_optional_colleges():
    schema = (Path(__file__).resolve().parents[2] / "database" / "schema.prisma").read_text()
    assert "model University {" in schema
    assert "colleges    College[]" in schema
    assert "universityId String?" in schema
    assert "university   University?" in schema
    for role in ("PLATFORM_SUPER_ADMIN", "UNIVERSITY_ADMIN", "COLLEGE_ADMIN", "T_AND_P_OFFICER", "DEPARTMENT_OFFICER", "STUDENT", "RECRUITER"):
        assert role in schema


