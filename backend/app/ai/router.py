from __future__ import annotations
import json
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from .prompts import PROMPTS, RULES
from .schemas import *
from .service import GeminiService

router = APIRouter(prefix="/api/ai", tags=["AI"])
_hits: dict[str, deque[float]] = defaultdict(deque)
_service: GeminiService | None = None

def configure_service(service: GeminiService | None):
    global _service
    _service = service

def _ai(request: Request) -> GeminiService:
    service = _service or getattr(request.app.state, "ai_service", None)
    if service is None:
        try:
            service = GeminiService()
            request.app.state.ai_service = service
        except RuntimeError as exc:
            raise HTTPException(503, "AI service is not configured on this server.") from exc
    return service

def _db_from(request: Request):
    from app.main import _db
    return _db(request)

async def _student(request: Request, authorization: str | None = Header(default=None)):
    from app.main import _db, _supabase_user
    user = await _supabase_user(authorization, "Student")
    student = await _db(request).student.find_first(where={"userId": user["id"]})
    if not student:
        raise HTTPException(403, "This account is not linked to an imported student profile.")
    return {"user_id": user["id"], "student_id": student.id, "college_id": student.collegeId, "student": student}

async def _admin_scope(request: Request, authorization: str | None = Header(default=None), university_id: str | None = Header(default=None, alias="X-University-ID")):
    from app.main import _db, _supabase_user
    user = await _supabase_user(authorization, "College or University Admin")
    db = _db(request)
    college_memberships = await db.collegemembership.find_many(where={"userId": user["id"], "role": "COLLEGE_ADMIN", "status": "APPROVED"})
    if college_memberships:
        return {"user_id": user["id"], "college_ids": list({m.collegeId for m in college_memberships})}
    memberships = await db.universitymembership.find_many(where={"userId": user["id"], "role": "UNIVERSITY_ADMIN", "status": "APPROVED"})
    if university_id:
        memberships = [m for m in memberships if m.universityId == university_id]
    if not memberships:
        raise HTTPException(403, "Approved College Admin or University Admin membership is required.")
    colleges = await db.college.find_many(where={"universityId": {"in": [m.universityId for m in memberships]}, "status": "APPROVED"})
    return {"user_id": user["id"], "college_ids": [c.id for c in colleges]}

def _limit(user_id: str):
    now = time.monotonic()
    events = _hits[user_id]
    while events and events[0] < now - 60:
        events.popleft()
    if len(events) >= 20:
        raise HTTPException(429, "AI request limit reached. Try again in a minute.")
    events.append(now)

async def _persist_analysis(request: Request, actor, capability: str, result: BaseModel):
    model = getattr(_db_from(request), "aianalysis", None)
    if model:
        await model.create(data={"id": str(uuid4()), "studentId": actor["student_id"], "collegeId": actor["college_id"], "kind": capability, "result": result.model_dump_json()})

@router.get("/health")
async def health():
    return {"configured": bool(os.getenv("GEMINI_API_KEY") and os.getenv("GEMINI_MODEL")), "model_supported": None, "connectivity": "not_checked"}

@router.post("/skills/analyze")
async def skills(payload: ProfileInput, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    student = actor["student"]
    data = {"student": {"name": student.fullName, "academic_year": student.academicYear}, **payload.model_dump()}
    result = await _ai(request).generate(RULES + " " + PROMPTS["skills"], data, SkillResult)
    allowed = {item.get("id") for item in payload.evidence}
    if any(not set(skill.evidence_ids) <= allowed for skill in result.skills):
        raise HTTPException(502, "AI referenced evidence that was not supplied.")
    await _persist_analysis(request, actor, "SKILL_PROFILE", result)
    return result

@router.post("/resume/generate")
async def resume(payload: ProfileInput, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    student = actor["student"]
    result = await _ai(request).generate(RULES + " " + PROMPTS["resume"], {"student": {"name": student.fullName, "academic_year": student.academicYear}, **payload.model_dump()}, ResumeResult)
    await _persist_analysis(request, actor, "RESUME", result)
    return result

@router.post("/interview/start")
async def interview_start(payload: InterviewStart, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    result = await _ai(request).generate(PROMPTS["questions"], {"role": payload.role, "type": payload.interview_type, "difficulty": payload.difficulty, "skills": payload.skills, "count": payload.question_count}, QuestionsResult)
    if len(result.questions) != payload.question_count:
        raise HTTPException(502, "AI returned an unexpected number of interview questions.")
    session_id = str(uuid4())
    await _db_from(request).aiinterviewsession.create(data={"id": session_id, "studentId": actor["student_id"], "collegeId": actor["college_id"], "role": payload.role, "interviewType": payload.interview_type, "difficulty": payload.difficulty, "questions": json.dumps(result.questions), "answers": "[]", "createdAt": datetime.now(timezone.utc)})
    return {"session_id": session_id, "questions": result.questions, "current_question": 0}

@router.get("/interview/{session_id}")
async def interview_session(session_id: str, request: Request, actor=Depends(_student)):
    session = await _db_from(request).aiinterviewsession.find_first(where={"id": session_id, "studentId": actor["student_id"]})
    if not session:
        raise HTTPException(404, "Interview session not found.")
    questions, answers = json.loads(session.questions), json.loads(session.answers)
    return {"session_id": session.id, "role": session.role, "questions": questions, "answers": answers, "current_question": len(answers), "complete": len(answers) == len(questions)}

@router.post("/interview/{session_id}/answer")
async def interview_answer(session_id: str, payload: InterviewAnswer, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    db = _db_from(request)
    session = await db.aiinterviewsession.find_first(where={"id": session_id, "studentId": actor["student_id"]})
    if not session:
        raise HTTPException(404, "Interview session not found.")
    questions, answers = json.loads(session.questions), json.loads(session.answers)
    if len(answers) >= len(questions):
        raise HTTPException(409, "This interview is already complete.")
    result = await _ai(request).generate(PROMPTS["evaluation"], {"question": questions[len(answers)], "answer": payload.answer, "role": session.role}, EvaluationResult)
    answers.append({"question": questions[len(answers)], "answer": payload.answer, **result.model_dump()})
    await db.aiinterviewsession.update(where={"id": session_id}, data={"answers": json.dumps(answers), "updatedAt": datetime.now(timezone.utc)})
    return {"feedback": result, "next_question": questions[len(answers)] if len(answers) < len(questions) else None, "complete": len(answers) == len(questions)}

@router.get("/interview/{session_id}/report")
async def interview_report(session_id: str, request: Request, actor=Depends(_student)):
    session = await _db_from(request).aiinterviewsession.find_first(where={"id": session_id, "studentId": actor["student_id"]})
    if not session:
        raise HTTPException(404, "Interview session not found.")
    answers = json.loads(session.answers)
    return {"role": session.role, "answers": answers, "completed": len(answers) == len(json.loads(session.questions)), "notice": "Practice feedback only; this score does not predict placement outcomes."}

@router.post("/learning-path/generate")
async def learning(payload: ProfileInput, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    result = await _ai(request).generate(RULES + " " + PROMPTS["learning"], payload.model_dump(), LearningResult)
    path_id = str(uuid4())
    await _db_from(request).learningpath.create(data={"id": path_id, "studentId": actor["student_id"], "collegeId": actor["college_id"], "result": result.model_dump_json(), "createdAt": datetime.now(timezone.utc)})
    return {"path_id": path_id, **result.model_dump()}

@router.patch("/learning-path/{path_id}/tasks/{task_index}")
async def update_learning_task(path_id: str, task_index: int, payload: TaskProgress, request: Request, actor=Depends(_student)):
    db = _db_from(request)
    path = await db.learningpath.find_first(where={"id": path_id, "studentId": actor["student_id"]})
    if not path:
        raise HTTPException(404, "Learning path not found.")
    value = json.loads(path.result)
    if task_index < 0 or task_index >= len(value.get("tasks", [])):
        raise HTTPException(404, "Learning task not found.")
    value["tasks"][task_index]["status"] = payload.status
    await db.learningpath.update(where={"id": path_id}, data={"result": json.dumps(value)})
    return {"path_id": path_id, "task_index": task_index, "status": payload.status}

@router.post("/industry/analyze")
async def industry(payload: IndustryInput, request: Request, actor=Depends(_admin_scope)):
    _limit(actor["user_id"])
    parsed = await _ai(request).generate(RULES + " " + PROMPTS["extract_jobs"], {"job_descriptions": payload.descriptions}, ExtractedJobs)
    if len(parsed.jobs) != len(payload.descriptions):
        raise HTTPException(502, "AI could not map all supplied job descriptions.")
    counts: dict[str, int] = {}
    for job in parsed.jobs:
        for skill in {s.strip().casefold() for s in job.skills if s.strip()}:
            counts[skill] = counts.get(skill, 0) + 1
    total = len(parsed.jobs)
    return {"job_count": total, "skill_demand": [{"skill": k, "jobs": n, "percentage": round(100*n/total, 1)} for k,n in sorted(counts.items(), key=lambda x:(-x[1],x[0]))], "roles": parsed.jobs, "emerging_skills": None, "emerging_skills_unavailable_reason": "No dated historical job description data is available.", "student_skill_gaps": None, "unavailable_metrics": ["Historical trends", "Aggregate student skill gaps"]}

@router.post("/company-match")
async def company_match(payload: MatcherInput, request: Request, actor=Depends(_student)):
    _limit(actor["user_id"])
    result = await _ai(request).generate(RULES + " " + PROMPTS["match"], {"student_skills": payload.student_skills, "requirements": [j.model_dump() for j in payload.jobs]}, MatchResult)
    source = {(job.company.casefold(), job.role.casefold()): {s.casefold() for s in job.requirements} for job in payload.jobs}
    student_skills = {skill.casefold() for skill in payload.student_skills}
    for match in result.matches:
        allowed_requirements = source.get((match.company.casefold(), match.role.casefold()))
        if allowed_requirements is None:
            raise HTTPException(502, "AI returned a company or role that was not supplied.")
        if not {s.casefold() for s in match.matching_skills} <= student_skills:
            raise HTTPException(502, "AI returned a matching skill absent from the supplied student profile.")
        if not {s.casefold() for s in match.missing_skills} <= allowed_requirements:
            raise HTTPException(502, "AI returned a missing skill absent from the supplied job requirements.")
    return {"matches": result.matches, "eligibility": "Determined only by trusted backend rules; not evaluated by AI."}
