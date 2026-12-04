import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import _admin, _supabase_user, app
from app.student_import import parse_file, validate_rows


@pytest.fixture(autouse=True)
def reset_app_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


def test_csv_parsing_trims_values_and_keeps_prn_as_text():
    content = b"Full Name,Email,PRN,Department,Academic Year,Division\n Rahul Patil , rahul@example.com ,001234,Computer Engineering,TE,A\n"
    row = parse_file(content, ".csv")[0]
    assert row["values"] == {
        "full_name": "Rahul Patil", "email": "rahul@example.com", "prn": "001234",
        "department": "Computer Engineering", "academic_year": "TE", "division": "A",
    }
    assert row["row_number"] == 2


def test_csv_missing_required_columns_fails():
    with pytest.raises(ValueError, match="Missing required columns"):
        parse_file(b"Full Name,Email,PRN\nA,a@example.com,1\n", ".csv")


def test_empty_csv_fails():
    with pytest.raises(ValueError, match="header row|no student records"):
        parse_file(b"", ".csv")


def test_fake_xlsx_content_fails_signature_check():
    with pytest.raises(ValueError, match="not a valid Excel workbook"):
        parse_file(b"Full Name,Email", ".xlsx")


def test_duplicate_prn_inside_upload_is_reported():
    rows = parse_file(b"Full Name,Email,PRN,Department,Academic Year\nA,a@example.com,001,Computing,TE\nB,b@example.com,001,Computing,TE\n", ".csv")
    department = type("Department", (), {"id": "dept-1"})()
    checked = validate_rows(rows, {"computing": department})
    assert checked[0]["status"] == "Valid"
    assert checked[1]["status"] == "Duplicate"
    assert "PRN duplicates row 2" in checked[1]["errors"][0]


def test_duplicate_email_inside_upload_is_reported_case_insensitively():
    rows = parse_file(b"Full Name,Email,PRN,Department,Academic Year\nA,a@example.com,001,Computing,TE\nB,A@example.com,002,Computing,TE\n", ".csv")
    department = type("Department", (), {"id": "dept-1"})()
    checked = validate_rows(rows, {"computing": department})
    assert checked[1]["status"] == "Duplicate"
    assert any("Email duplicates row 2" in error for error in checked[1]["errors"])


def test_existing_prn_and_email_are_duplicate():
    rows = parse_file(b"Full Name,Email,PRN,Department,Academic Year\nA,a@example.com,001,Computing,TE\n", ".csv")
    department = type("Department", (), {"id": "dept-1"})()
    checked = validate_rows(rows, {"computing": department}, ["001"], ["a@example.com"])
    assert checked[0]["status"] == "Duplicate"
    assert any("PRN already exists" in error for error in checked[0]["errors"])
    assert any("Email already exists" in error for error in checked[0]["errors"])


def test_bad_email_and_foreign_department_are_invalid():
    rows = parse_file(b"Full Name,Email,PRN,Department,Academic Year\nA,not-an-email,001,Other College Dept,TE\n", ".csv")
    checked = validate_rows(rows, {})
    assert checked[0]["status"] == "Invalid"
    assert "Email format is invalid." in checked[0]["errors"]
    assert "Department does not belong to your college or was not found." in checked[0]["errors"]


def test_missing_required_cell_is_invalid_and_division_is_optional():
    rows = parse_file(b"Full Name,Email,PRN,Department,Academic Year,Division\nA,,001,Computing,TE,\n", ".csv")
    department = type("Department", (), {"id": "dept-1"})()
    checked = validate_rows(rows, {"computing": department})
    assert checked[0]["status"] == "Invalid"
    assert checked[0]["division"] == ""
    assert "Email is required." in checked[0]["errors"]


def test_import_endpoint_rejects_anonymous_user():
    response = TestClient(app).get("/api/college/students/import/history")
    assert response.status_code == 401
    assert "College Admin" in response.json()["detail"]


def test_supabase_auth_token_is_verified_and_only_server_user_fields_are_kept(monkeypatch):
    class Response:
        status_code = 200
        def json(self):
            return {"id": "admin-1", "email": "admin@example.com", "user_metadata": {"role": "COLLEGE_ADMIN"}, "college_id": "attacker-controlled"}

    class Client:
        def __init__(self, timeout):
            assert timeout == 5.0
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def get(self, url, headers):
            assert url == "https://placeiq.example/auth/v1/user"
            assert headers == {"apikey": "publishable-key", "Authorization": "Bearer valid-token"}
            return Response()

    monkeypatch.setenv("SUPABASE_URL", "https://placeiq.example/")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "publishable-key")
    monkeypatch.setattr("app.main.httpx.AsyncClient", Client)
    user = asyncio.run(_supabase_user("Bearer valid-token"))
    assert user == {"id": "admin-1", "email": "admin@example.com"}


def test_supabase_auth_rejects_expired_or_invalid_token(monkeypatch):
    from fastapi import HTTPException

    class Response:
        status_code = 401
    class Client:
        def __init__(self, timeout): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None
        async def get(self, *args, **kwargs): return Response()

    monkeypatch.setenv("SUPABASE_URL", "https://placeiq.example")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "publishable-key")
    monkeypatch.setattr("app.main.httpx.AsyncClient", Client)
    with pytest.raises(HTTPException) as error:
        asyncio.run(_supabase_user("Bearer expired-token"))
    assert error.value.status_code == 401


class FakeModel:
    def __init__(self, rows=None):
        self.rows = rows or []
        self.fail_create = False

    async def find_many(self, where=None, **kwargs):
        where = where or {}
        result = list(self.rows)
        for key in ("collegeId", "userId", "role", "status", "id"):
            if key in where and not isinstance(where[key], dict):
                result = [row for row in result if getattr(row, key, None) == where[key]]
        if "id" in where and isinstance(where["id"], dict):
            result = [row for row in result if row.id in where["id"].get("in", [])]
        if "OR" in where:
            clauses = where["OR"]
            result = [row for row in result if any(getattr(row, field, None) in match[field].get("in", []) for match in clauses for field in match)]
        return result

    async def find_first(self, where=None):
        return next(iter(await self.find_many(where)), None)

    async def create(self, data):
        if self.fail_create:
            raise RuntimeError("simulated database failure")
        row = SimpleNamespace(**data)
        self.rows.append(row)
        return row

    async def update(self, where, data):
        row = await self.find_first(where)
        if not row:
            raise LookupError("not found")
        for key, value in data.items():
            setattr(row, key, value)
        return row


class FakePrisma:
    def __init__(self, student_rows=None):
        self.department = FakeModel([SimpleNamespace(id="dept-1", collegeId="college-1", name="Computing")])
        self.student = FakeModel(student_rows)
        self.bulkimportjob = FakeModel()

    @asynccontextmanager
    async def tx(self):
        before_students = list(self.student.rows)
        before_jobs = [SimpleNamespace(**vars(row)) for row in self.bulkimportjob.rows]
        try:
            yield self
        except Exception:
            self.student.rows[:] = before_students
            self.bulkimportjob.rows[:] = before_jobs
            raise


def _run_import(csv_content, existing_students=None):
    client_db = FakePrisma(existing_students)
    app.dependency_overrides[_admin] = lambda: {"user_id": "admin-1", "college_id": "college-1"}
    from app.main import _db
    app.dependency_overrides[_db] = lambda: client_db
    client = TestClient(app)
    preview = client.post("/api/college/students/import/preview", files={"file": ("students.csv", csv_content, "text/csv")})
    assert preview.status_code == 200
    return client, client_db, preview.json()


def _clear_overrides():
    app.dependency_overrides.clear()


def test_csv_preview_and_confirm_import_student_without_creating_auth_account():
    client, db, preview = _run_import(b"Full Name,Email,PRN,Department,Academic Year,Division\nA Student,a@example.com,001,Computing,TE,A\n")
    assert preview["valid_records"] == 1
    assert len(db.student.rows) == 0  # Preview is read-only for Student rows.
    response = client.post("/api/college/students/import/confirm", json={"import_id": preview["import_id"]})
    assert response.status_code == 200
    assert db.student.rows[0].provisioningStatus == "NOT_CREATED"
    assert response.json()["accounts_created"] == 0
    _clear_overrides()


def test_existing_prn_is_reported_in_preview():
    old = SimpleNamespace(id="old", collegeId="college-1", prn="001", email="old@example.com")
    client, db, preview = _run_import(b"Full Name,Email,PRN,Department,Academic Year\nA Student,a@example.com,001,Computing,TE\n", [old])
    assert preview["duplicate_records"] == 1
    assert preview["records"][0]["status"] == "Duplicate"
    assert len(db.student.rows) == 1
    _clear_overrides()


def test_authenticated_admin_college_is_derived_from_approved_membership(monkeypatch):
    class Memberships:
        async def find_many(self, where):
            return [SimpleNamespace(collegeId="college-2")]

    request = SimpleNamespace(state=SimpleNamespace(), app=SimpleNamespace(state=SimpleNamespace(prisma=SimpleNamespace(collegemembership=Memberships()))))
    async def verified_user(_authorization):
        return {"id": "admin-1", "email": "admin@example.com"}
    monkeypatch.setattr("app.main._supabase_user", verified_user)
    actor = asyncio.run(_admin(request, "Bearer verified-token"))
    assert actor == {"user_id": "admin-1", "college_id": "college-2"}


def test_failed_database_insert_rolls_back_and_records_failed_job():
    csv_content = b"Full Name,Email,PRN,Department,Academic Year\nA Student,a@example.com,001,Computing,TE\n"
    client, db, preview = _run_import(csv_content)
    db.student.fail_create = True
    response = client.post("/api/college/students/import/confirm", json={"import_id": preview["import_id"]})
    assert response.status_code == 500
    assert db.student.rows == []
    assert db.bulkimportjob.rows[0].status == "FAILED"


def test_cancel_clears_pending_preview_records():
    csv_content = b"Full Name,Email,PRN,Department,Academic Year\nA Student,a@example.com,001,Computing,TE\n"
    client, db, preview = _run_import(csv_content)
    response = client.post("/api/college/students/import/cancel", json={"import_id": preview["import_id"]})
    assert response.status_code == 200
    assert db.bulkimportjob.rows[0].status == "CANCELLED"
    assert db.bulkimportjob.rows[0].previewData == "[]"


def test_valid_xlsx_template_data_parses_when_openpyxl_is_available():
    openpyxl = pytest.importorskip("openpyxl")
    from io import BytesIO
    workbook = openpyxl.Workbook()
    sheet = workbook.active
    sheet.append(["Full Name", "Email", "PRN", "Department", "Academic Year", "Division"])
    sheet.append(["A Student", "a@example.com", "0012", "Computing", "TE", "A"])
    output = BytesIO()
    workbook.save(output)
    parsed = parse_file(output.getvalue(), ".xlsx")
    assert parsed[0]["values"]["prn"] == "0012"
