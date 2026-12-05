from __future__ import annotations

import csv
import io
import json
import logging
import os
import secrets
import zipfile
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from contextlib import asynccontextmanager
import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from app.student_import import MAX_ROWS, REQUIRED_COLUMNS, parse_file, validate_rows

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(application: FastAPI):
    client = None
    from app.ai.service import GeminiService
    try:
        application.state.ai_service = GeminiService()
        logger.info("Gemini configuration is available.")
    except RuntimeError:
        application.state.ai_service = None
        logger.error("AI is disabled: GEMINI_API_KEY and GEMINI_MODEL must both be configured.")
    if os.getenv("DATABASE_URL"):
        try:
            from prisma import Prisma
            client = Prisma()
            await client.connect()
            application.state.prisma = client
        except Exception:
            logger.exception("Prisma could not connect; import endpoints will return 503.")
            application.state.prisma = None
    else:
        application.state.prisma = None
    yield
    if client is not None:
        await client.disconnect()


app = FastAPI(title="EDULINK API", version="0.2.0", lifespan=lifespan)
from app.ai.router import router as ai_router
MAX_FILE_BYTES = 10 * 1024 * 1024


def _db(request: Request):
    db = getattr(request.app.state, "prisma", None)
    if db is None:
        raise HTTPException(status_code=503, detail="Database storage is not configured.")
    return db


async def _supabase_user(authorization: str | None, required_role: str = "College Admin") -> dict[str, str]:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail=f"Sign in with an approved {required_role} account to continue.")
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    publishable_key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
    if not supabase_url or not publishable_key:
        raise HTTPException(status_code=503, detail="Supabase authentication is not configured on this server.")
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                f"{supabase_url}/auth/v1/user",
                headers={"apikey": publishable_key, "Authorization": f"Bearer {token.strip()}"},
            )
    except httpx.HTTPError as exc:
        logger.warning("Supabase Auth validation is unavailable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not validate the sign-in session. Try again.") from exc
    if response.status_code in {401, 403}:
        raise HTTPException(status_code=401, detail="Your sign-in session is invalid or expired. Sign in again.")
    if response.status_code != 200:
        raise HTTPException(status_code=503 if response.status_code >= 500 else 401, detail="Could not validate the sign-in session.")
    try:
        user = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="Supabase Auth returned an invalid response.") from exc
    user_id = user.get("id") if isinstance(user, dict) else None
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(status_code=401, detail="Supabase Auth did not return a valid user.")
    return {"id": user_id, "email": str(user.get("email") or "")}


async def _admin(request: Request, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    principal = await _supabase_user(authorization)
    user_id = principal["id"]
    db = _db(request)
    memberships = await db.collegemembership.find_many(
        where={"userId": str(user_id), "status": "APPROVED", "role": "COLLEGE_ADMIN"}
    )
    if not memberships:
        raise HTTPException(status_code=403, detail="Only an approved College Admin can manage students.")
    active_college_id = principal.get("college_id") if isinstance(principal, dict) else getattr(principal, "college_id", None)
    if active_college_id:
        membership = next((m for m in memberships if m.collegeId == str(active_college_id)), None)
    elif len(memberships) == 1:
        membership = memberships[0]
    else:
        raise HTTPException(status_code=403, detail="Select an approved college in your authenticated session to continue.")
    if not membership:
        raise HTTPException(status_code=403, detail="Your authenticated session does not have access to that college.")
    return {"user_id": str(user_id), "college_id": membership.collegeId}


async def _university_admin(
    request: Request,
    authorization: str | None = Header(default=None),
    university_id: str | None = Header(default=None, alias="X-University-ID"),
) -> dict[str, str]:
    principal = await _supabase_user(authorization, "University Admin")
    db = _db(request)
    memberships = await db.universitymembership.find_many(where={
        "userId": principal["id"], "status": "APPROVED", "role": "UNIVERSITY_ADMIN",
    })
    if university_id:
        membership = next((m for m in memberships if m.universityId == university_id), None)
    elif len(memberships) == 1:
        membership = memberships[0]
    else:
        membership = None
    if not membership:
        raise HTTPException(status_code=403, detail="No approved University Admin membership grants access to this university.")
    return {"user_id": principal["id"], "university_id": membership.universityId}


async def _platform_admin(request: Request, authorization: str | None = Header(default=None)) -> dict[str, str]:
    principal = await _supabase_user(authorization, "Platform Super Admin")
    db = _db(request)
    membership = await db.platformmembership.find_first(where={
        "userId": principal["id"], "status": "APPROVED", "role": "PLATFORM_SUPER_ADMIN",
    })
    if not membership:
        raise HTTPException(status_code=403, detail="Only an approved Platform Super Admin can perform this action.")
    return {"user_id": principal["id"]}


def _audit(db, *, actor_id: str, action: str, target_type: str, target_id: str,
           university_id: str | None = None, college_id: str | None = None,
           details: dict[str, str] | None = None):
    return db.auditevent.create(data={
        "id": str(uuid4()), "actorUserId": actor_id, "action": action,
        "targetType": target_type, "targetId": target_id,
        "universityId": university_id, "collegeId": college_id,
        "details": json.dumps(details or {}), "createdAt": datetime.now(timezone.utc),
    })


def _required_text(payload: dict, field: str, label: str, max_length: int = 200) -> str:
    value = payload.get(field)
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > max_length:
        raise HTTPException(status_code=422, detail=f"{label} is required and must be at most {max_length} characters.")
    return value.strip()


def _optional_text(payload: dict, field: str, label: str, max_length: int = 500) -> str | None:
    value = payload.get(field)
    if value is None or value == "":
        return None
    if not isinstance(value, str) or len(value.strip()) > max_length:
        raise HTTPException(status_code=422, detail=f"{label} must be at most {max_length} characters.")
    return value.strip() or None


@app.get("/api/university/memberships")
async def university_memberships(request: Request, authorization: str | None = Header(default=None)):
    principal = await _supabase_user(authorization, "University Admin")
    db = _db(request)
    memberships = await db.universitymembership.find_many(where={
        "userId": principal["id"], "status": "APPROVED", "role": "UNIVERSITY_ADMIN",
    })
    if not memberships:
        raise HTTPException(status_code=403, detail="No approved University Admin membership was found.")
    universities = await db.university.find_many(where={"id": {"in": [m.universityId for m in memberships]}})
    by_id = {u.id: u for u in universities}
    return {"universities": [
        {"university_id": m.universityId, "name": by_id[m.universityId].name}
        for m in memberships if m.universityId in by_id
    ]}


@app.patch("/api/university/settings")
async def update_university_settings(payload: dict, actor=Depends(_university_admin), db=Depends(_db)):
    allowed = {"name", "email", "address"}
    if not payload or set(payload) - allowed:
        raise HTTPException(status_code=422, detail="Provide one or more supported university settings: name, email, address.")
    updates = {}
    if "name" in payload:
        updates["name"] = _required_text(payload, "name", "University name")
    if "email" in payload:
        updates["email"] = _optional_text(payload, "email", "Email", 254)
        if updates["email"] and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", updates["email"]):
            raise HTTPException(status_code=422, detail="Email format is invalid.")
    if "address" in payload:
        updates["address"] = _optional_text(payload, "address", "Address")
    university = await db.university.update(where={"id": actor["university_id"]}, data=updates)
    await _audit(db, actor_id=actor["user_id"], action="UNIVERSITY_SETTINGS_UPDATED",
                 target_type="University", target_id=university.id, university_id=university.id,
                 details={"fields": ",".join(sorted(updates))})
    return {"university_id": university.id, "name": university.name, "email": university.email, "address": university.address}


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/university/dashboard")
async def university_dashboard(actor=Depends(_university_admin), db=Depends(_db)):
    university = await db.university.find_unique(where={"id": actor["university_id"]})
    if not university:
        raise HTTPException(status_code=404, detail="University not found.")
    colleges = await db.college.find_many(
        where={"universityId": actor["university_id"]}, order={"name": "asc"}
    )
    college_ids = [college.id for college in colleges]
    approved_ids = [college.id for college in colleges if college.status == "APPROVED"]
    if approved_ids:
        students = await db.student.count(where={"collegeId": {"in": approved_ids}})
        departments = await db.department.find_many(where={"collegeId": {"in": approved_ids}}, order={"name": "asc"})
        officer_count = await db.collegemembership.count(where={
            "collegeId": {"in": approved_ids}, "status": "APPROVED", "role": "T_AND_P_OFFICER",
        })
    else:
        students, departments, officer_count = 0, [], 0
    department_statistics = []
    for department in departments:
        count = await db.student.count(where={"departmentId": department.id})
        department_statistics.append({
            "department_id": department.id, "department": department.name,
            "college_id": department.collegeId, "student_count": count,
            "placement_rate": None,
        })
    college_comparison = []
    for college in colleges:
        student_count = await db.student.count(where={"collegeId": college.id}) if college.status == "APPROVED" else 0
        department_count = await db.department.count(where={"collegeId": college.id}) if college.status == "APPROVED" else 0
        college_comparison.append({
            "college_id": college.id, "college": college.name, "status": college.status,
            "student_count": student_count, "department_count": department_count,
            "placement_rate": None,
        })
    return {
        "university_id": actor["university_id"],
        "university": {"name": university.name, "email": university.email, "address": university.address},
        "total_colleges": len(colleges),
        "total_students": students, "total_departments": len(departments),
        "total_t_and_p_officers": officer_count, "placement_rate": None,
        "skill_coverage": None, "placement_progress": None,
        "college_comparison": college_comparison,
        "department_statistics": department_statistics,
        "unavailable_metrics": ["Placement rates", "Skill coverage", "Placement progress"],
        "colleges": [{"college_id": c.id, "name": c.name, "code": c.code, "status": c.status} for c in colleges],
    }


@app.get("/api/university/colleges")
async def university_colleges(actor=Depends(_university_admin), db=Depends(_db)):
    colleges = await db.college.find_many(
        where={"universityId": actor["university_id"]}, order={"name": "asc"}
    )
    result = []
    for college in colleges:
        approved = college.status == "APPROVED"
        result.append({
            "college_id": college.id, "name": college.name, "code": college.code,
            "email": college.email, "address": college.address, "status": college.status,
            "student_count": await db.student.count(where={"collegeId": college.id}) if approved else 0,
            "department_count": await db.department.count(where={"collegeId": college.id}) if approved else 0,
        })
    return {"colleges": result}


@app.get("/api/university/colleges/{college_id}")
async def university_college_detail(college_id: str, actor=Depends(_university_admin), db=Depends(_db)):
    college = await db.college.find_first(where={"id": college_id, "universityId": actor["university_id"]})
    if not college:
        raise HTTPException(status_code=404, detail="College not found in your university.")
    approved = college.status == "APPROVED"
    departments = await db.department.find_many(where={"collegeId": college.id}, order={"name": "asc"}) if approved else []
    return {
        "college_id": college.id, "name": college.name, "code": college.code,
        "email": college.email, "address": college.address, "status": college.status,
        "student_count": await db.student.count(where={"collegeId": college.id}) if approved else 0,
        "departments": [{"department_id": d.id, "name": d.name,
                         "student_count": await db.student.count(where={"departmentId": d.id})}
                        for d in departments],
        "placement_rate": None, "skill_coverage": None,
    }


@app.post("/api/university/colleges", status_code=201)
async def register_university_college(payload: dict, actor=Depends(_university_admin), db=Depends(_db)):
    name = _required_text(payload, "name", "College name")
    code = _optional_text(payload, "code", "College code", 50)
    email = _optional_text(payload, "email", "Email", 254)
    address = _optional_text(payload, "address", "Address")
    if email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=422, detail="Email format is invalid.")
    college_id = str(uuid4())
    try:
        college = await db.college.create(data={
            "id": college_id, "name": name, "code": code, "email": email,
            "address": address, "universityId": actor["university_id"],
            "status": "PENDING", "createdAt": datetime.now(timezone.utc),
        })
    except Exception as exc:
        raise HTTPException(status_code=409, detail="A college with this code already exists.") from exc
    await _audit(db, actor_id=actor["user_id"], action="COLLEGE_REGISTRATION_REQUESTED",
                 target_type="College", target_id=college.id, university_id=actor["university_id"])
    return {"college_id": college.id, "name": college.name, "status": college.status}


@app.post("/api/platform/universities", status_code=201)
async def create_university(payload: dict, actor=Depends(_platform_admin), db=Depends(_db)):
    name = _required_text(payload, "name", "University name")
    code = _required_text(payload, "code", "University code", 50)
    email = _optional_text(payload, "email", "Email", 254)
    address = _optional_text(payload, "address", "Address")
    if email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=422, detail="Email format is invalid.")
    university_id = str(uuid4())
    try:
        university = await db.university.create(data={
            "id": university_id, "name": name, "code": code, "email": email,
            "address": address, "status": "ACTIVE", "createdAt": datetime.now(timezone.utc),
        })
    except Exception as exc:
        raise HTTPException(status_code=409, detail="A university with this code already exists.") from exc
    await _audit(db, actor_id=actor["user_id"], action="UNIVERSITY_CREATED",
                 target_type="University", target_id=university.id)
    return {"university_id": university.id, "name": university.name, "status": university.status}


@app.post("/api/platform/universities/{university_id}/admins", status_code=201)
async def assign_university_admin(university_id: str, payload: dict, actor=Depends(_platform_admin), db=Depends(_db)):
    try:
        target_user_id = str(UUID(_required_text(payload, "user_id", "Supabase user ID", 36)))
        university_id = str(UUID(university_id))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="A valid user ID and university ID are required.") from exc
    university = await db.university.find_unique(where={"id": university_id})
    if not university:
        raise HTTPException(status_code=404, detail="University not found.")
    existing = await db.universitymembership.find_first(where={
        "universityId": university_id, "userId": target_user_id, "role": "UNIVERSITY_ADMIN",
    })
    if existing:
        membership = await db.universitymembership.update(where={"id": existing.id}, data={"status": "APPROVED"})
        action = "UNIVERSITY_ADMIN_ROLE_REAPPROVED"
    else:
        membership = await db.universitymembership.create(data={
            "id": str(uuid4()), "universityId": university_id, "userId": target_user_id,
            "role": "UNIVERSITY_ADMIN", "status": "APPROVED", "createdAt": datetime.now(timezone.utc),
        })
        action = "UNIVERSITY_ADMIN_ROLE_ASSIGNED"
    await _audit(db, actor_id=actor["user_id"], action=action,
                 target_type="UniversityMembership", target_id=membership.id, university_id=university_id)
    return {"membership_id": membership.id, "university_id": university_id, "role": "UNIVERSITY_ADMIN", "status": "APPROVED"}


@app.delete("/api/platform/universities/{university_id}/admins/{user_id}")
async def revoke_university_admin(university_id: str, user_id: str, actor=Depends(_platform_admin), db=Depends(_db)):
    try:
        university_id = str(UUID(university_id))
        user_id = str(UUID(user_id))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="A valid user ID and university ID are required.") from exc
    membership = await db.universitymembership.find_first(where={
        "universityId": university_id, "userId": user_id, "role": "UNIVERSITY_ADMIN",
    })
    if not membership:
        raise HTTPException(status_code=404, detail="University Admin membership not found.")
    revoked = await db.universitymembership.update(where={"id": membership.id}, data={"status": "REVOKED"})
    await _audit(db, actor_id=actor["user_id"], action="UNIVERSITY_ADMIN_ROLE_REVOKED",
                 target_type="UniversityMembership", target_id=revoked.id, university_id=university_id)
    return {"membership_id": revoked.id, "status": revoked.status}


@app.patch("/api/platform/colleges/{college_id}/status")
async def review_college_registration(college_id: str, payload: dict, actor=Depends(_platform_admin), db=Depends(_db)):
    status = payload.get("status")
    if status not in {"APPROVED", "REJECTED"}:
        raise HTTPException(status_code=422, detail="Status must be APPROVED or REJECTED.")
    college = await db.college.find_unique(where={"id": college_id})
    if not college:
        raise HTTPException(status_code=404, detail="College not found.")
    updated = await db.college.update(where={"id": college_id}, data={"status": status, "updatedAt": datetime.now(timezone.utc)})
    await _audit(db, actor_id=actor["user_id"], action=f"COLLEGE_REGISTRATION_{status}",
                 target_type="College", target_id=college_id, university_id=college.universityId,
                 college_id=college_id)
    return {"college_id": updated.id, "status": updated.status}


@app.get("/api/college/students/import/template")
async def import_template(format: str = "csv", _actor=Depends(_admin)):
    if format not in {"csv", "xlsx"}:
        raise HTTPException(status_code=400, detail="Template format must be csv or xlsx.")
    rows = [list(REQUIRED_COLUMNS), ["Rahul Patil", "rahul@example.com", "00123456", "Computer Engineering", "TE", "A"]]
    if format == "csv":
        output = io.StringIO()
        csv.writer(output).writerows(rows)
        content, mime, filename = output.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8", "edulink-student-template.csv"
    else:
        try:
            from openpyxl import Workbook
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="Excel template support is not installed.") from exc
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Students"
        for row in rows:
            sheet.append(row)
        stream = io.BytesIO()
        workbook.save(stream)
        content, mime, filename = stream.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "edulink-student-template.xlsx"
    return StreamingResponse(io.BytesIO(content), media_type=mime, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@app.post("/api/college/students/import/preview")
async def import_preview(file: UploadFile = File(...), actor=Depends(_admin), db=Depends(_db)):
    name = Path(file.filename or "").name
    suffix = Path(name).suffix.lower()
    if suffix not in {".csv", ".xlsx"}:
        raise HTTPException(status_code=415, detail="Upload an .xlsx or .csv file.")
    raw = await file.read(MAX_FILE_BYTES + 1)
    if len(raw) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="The file exceeds the 10 MB limit.")
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    try:
        rows = parse_file(raw, suffix)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if len(rows) > MAX_ROWS:
        raise HTTPException(status_code=413, detail=f"The file exceeds the {MAX_ROWS:,} row limit.")

    departments = await db.department.find_many(where={"collegeId": actor["college_id"]})
    department_by_name = {d.name.casefold().strip(): d for d in departments}
    prn_values = list({row["values"]["prn"].casefold() for row in rows if row["values"]["prn"]})
    email_values = list({row["values"]["email"].casefold() for row in rows if row["values"]["email"]})
    existing = await db.student.find_many(where={"collegeId": actor["college_id"], "OR": [{"prn": {"in": prn_values, "mode": "insensitive"}}, {"email": {"in": email_values, "mode": "insensitive"}}]}) if prn_values or email_values else []
    existing_prn = {s.prn.casefold() for s in existing}
    existing_email = {s.email.casefold() for s in existing}
    normalized = validate_rows(rows, department_by_name, existing_prn, existing_email)
    valid = [r for r in normalized if r["status"] == "Valid"]
    duplicate = [r for r in normalized if r["status"] == "Duplicate"]
    invalid = [r for r in normalized if r["status"] == "Invalid"]
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    job = await db.bulkimportjob.create(data={
        "id": token, "collegeId": actor["college_id"], "uploadedBy": actor["user_id"], "fileName": name,
        "totalRecords": len(rows), "successfulRecords": 0, "duplicateRecords": len(duplicate), "invalidRecords": len(invalid),
        "status": "PENDING", "previewData": json.dumps(normalized), "createdAt": now, "updatedAt": now,
    })
    return {"import_id": job.id, "file_name": name, "total_records": len(rows), "valid_records": len(valid), "duplicate_records": len(duplicate), "invalid_records": len(invalid), "records": normalized}


@app.post("/api/college/students/import/confirm")
async def confirm_import(payload: dict, actor=Depends(_admin), db=Depends(_db)):
    import_id = payload.get("import_id")
    if not isinstance(import_id, str) or not import_id:
        raise HTTPException(status_code=422, detail="import_id is required.")
    job = await db.bulkimportjob.find_first(where={"id": import_id, "collegeId": actor["college_id"], "uploadedBy": actor["user_id"], "status": "PENDING"})
    if not job:
        raise HTTPException(status_code=404, detail="This pending import was not found for your college.")
    rows = json.loads(job.previewData)
    candidates = [r for r in rows if r["status"] == "Valid"]
    try:
        async with db.tx() as tx:
            prns = [r["prn"].casefold() for r in candidates]
            emails = [r["email"].casefold() for r in candidates]
            raced = await tx.student.find_many(where={"collegeId": actor["college_id"], "OR": [{"prn": {"in": prns, "mode": "insensitive"}}, {"email": {"in": emails, "mode": "insensitive"}}]}) if candidates else []
            conflict_prn = {r.prn.casefold() for r in raced}
            conflict_email = {r.email.casefold() for r in raced}
            department_ids = {r["department_id"] for r in candidates if r["department_id"]}
            allowed_departments = await tx.department.find_many(where={"id": {"in": list(department_ids)}, "collegeId": actor["college_id"]}) if department_ids else []
            allowed_department_ids = {d.id for d in allowed_departments}
            inserted = 0
            updated_rows = []
            for row in candidates:
                if row["department_id"] not in allowed_department_ids:
                    raise HTTPException(status_code=409, detail="A department changed after preview. Preview the file again.")
                if row["prn"].casefold() in conflict_prn or row["email"].casefold() in conflict_email:
                    row["status"] = "Duplicate"
                    row["errors"].append("PRN or email was added after preview.")
                    updated_rows.append(row)
                    continue
                await tx.student.create(data={"collegeId": actor["college_id"], "departmentId": row["department_id"], "fullName": row["full_name"], "email": row["email"], "prn": row["prn"], "academicYear": row["academic_year"], "division": row["division"] or None, "provisioningStatus": "NOT_CREATED"})
                row["status"] = "Imported"
                updated_rows.append(row)
                inserted += 1
            status = "COMPLETED" if inserted == job.totalRecords - job.invalidRecords - job.duplicateRecords else "PARTIALLY_COMPLETED"
            candidate_numbers = {r["row_number"] for r in candidates}
            untouched_rows = [r for r in rows if r["row_number"] not in candidate_numbers]
            await tx.bulkimportjob.update(where={"id": job.id}, data={"status": status, "successfulRecords": inserted, "duplicateRecords": job.duplicateRecords + len(candidates) - inserted, "previewData": json.dumps(untouched_rows + updated_rows), "updatedAt": datetime.now(timezone.utc)})
    except HTTPException:
        raise
    except Exception as exc:
        # No student rows are committed if the Prisma transaction fails.
        try:
            await db.bulkimportjob.update(where={"id": job.id}, data={"status": "FAILED", "updatedAt": datetime.now(timezone.utc)})
        except Exception:
            logger.exception("Could not record failed bulk import job %s", job.id)
        raise HTTPException(status_code=500, detail="Import failed while saving records. No partial import was committed.") from exc
    return {"import_id": job.id, "status": status, "successful_records": inserted, "duplicate_records": job.duplicateRecords + len(candidates) - inserted, "invalid_records": job.invalidRecords, "accounts_created": 0}


@app.post("/api/college/students/import/cancel")
async def cancel_import(payload: dict, actor=Depends(_admin), db=Depends(_db)):
    import_id = payload.get("import_id")
    if not isinstance(import_id, str) or not import_id:
        raise HTTPException(status_code=422, detail="import_id is required.")
    job = await db.bulkimportjob.find_first(where={"id": import_id, "collegeId": actor["college_id"], "uploadedBy": actor["user_id"], "status": "PENDING"})
    if not job:
        raise HTTPException(status_code=404, detail="This pending import was not found for your college.")
    await db.bulkimportjob.update(where={"id": job.id}, data={"status": "CANCELLED", "previewData": "[]", "updatedAt": datetime.now(timezone.utc)})
    return {"import_id": job.id, "status": "CANCELLED"}


@app.get("/api/college/students/import/history")
async def import_history(actor=Depends(_admin), db=Depends(_db)):
    jobs = await db.bulkimportjob.find_many(where={"collegeId": actor["college_id"]}, order={"createdAt": "desc"}, take=100)
    return {"imports": [{"import_id": j.id, "date": j.createdAt.isoformat(), "file_name": j.fileName, "total_records": j.totalRecords, "successful_records": j.successfulRecords, "duplicate_records": j.duplicateRecords, "invalid_records": j.invalidRecords, "status": j.status} for j in jobs]}


@app.get("/api/college/students/import/history/{import_id}")
async def import_history_detail(import_id: str, actor=Depends(_admin), db=Depends(_db)):
    job = await db.bulkimportjob.find_first(where={"id": import_id, "collegeId": actor["college_id"]})
    if not job:
        raise HTTPException(status_code=404, detail="Import not found for your college.")
    return {"import_id": job.id, "date": job.createdAt.isoformat(), "file_name": job.fileName, "total_records": job.totalRecords, "successful_records": job.successfulRecords, "duplicate_records": job.duplicateRecords, "invalid_records": job.invalidRecords, "status": job.status, "records": json.loads(job.previewData)}


app.include_router(ai_router)
