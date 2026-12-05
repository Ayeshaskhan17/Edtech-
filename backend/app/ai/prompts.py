RULES = """Use only facts in the supplied data. Never invent qualifications, credentials, projects, jobs, companies, vacancies, or statistics. Return only the requested JSON schema. Do not make consequential eligibility or hiring decisions."""
PROMPTS = {
    "skills": "Identify skills from the student's claims and supplied evidence. Keep self-declared and evidence-linked skills distinct; never mark anything verified. Include evidence IDs only from the input. Return skills, missing_evidence, recommendations.",
    "resume": "Create an editable professional resume from supplied facts only. Empty sections must be empty, not fabricated. Do not inflate unverified claims.",
    "questions": "Create role-specific mock interview questions for the requested type and difficulty. Return exactly the requested number of concise questions.",
    "evaluation": "Give constructive practice feedback on the answer. Score only this answer using a 0-100 rubric and identify weak topics. State no prediction of placement outcome.",
    "learning": "Create an actionable sequenced learning plan. Tasks should have measurable outcomes and favor projects that create evidence. Do not assert unavailable resources or URLs.",
    "extract_jobs": "Extract role and unique requested skills from each supplied real job description. Preserve one result per input. Do not infer trends or statistics.",
    "match": "Compare student skills with only the supplied company requirements. Explain overlap and gaps. Do not determine eligibility, shortlist, reject, or invent openings.",
}
