from __future__ import annotations

import csv
import io
import json
import logging
import os
import secrets
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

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


app = FastAPI(title="PlaceIQ API", version="0.2.0", lifespan=lifespan)
MAX_FILE_BYTES = 10 * 1024 * 1024


def _db(request: Request):
    db = getattr(request.app.state, "prisma", None)
    if db is None:
        raise HTTPException(status_code=503, detail="Student import storage is not configured.")
    return db


async def _supabase_user(authorization: str | None) -> dict[str, str]:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="Sign in with an approved College Admin account to continue.")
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


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/college/students/import/template")
async def import_template(format: str = "csv", _actor=Depends(_admin)):
    if format not in {"csv", "xlsx"}:
        raise HTTPException(status_code=400, detail="Template format must be csv or xlsx.")
    rows = [list(REQUIRED_COLUMNS), ["Rahul Patil", "rahul@example.com", "00123456", "Computer Engineering", "TE", "A"]]
    if format == "csv":
        output = io.StringIO()
        csv.writer(output).writerows(rows)
        content, mime, filename = output.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8", "placeiq-student-template.csv"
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
        content, mime, filename = stream.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "placeiq-student-template.xlsx"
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
