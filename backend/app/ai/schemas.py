from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

class ProfileInput(StrictModel):
    skills: list[str] = Field(default_factory=list, max_length=80)
    projects: list[str] = Field(default_factory=list, max_length=30)
    certificates: list[str] = Field(default_factory=list, max_length=30)
    evidence: list[dict[str, str]] = Field(default_factory=list, max_length=100)

class JobRequirement(StrictModel):
    company: str = Field(min_length=1, max_length=150)
    role: str = Field(min_length=1, max_length=150)
    requirements: list[str] = Field(min_length=1, max_length=100)
    eligibility: list[str] = Field(default_factory=list, max_length=30)

class JobsInput(StrictModel):
    jobs: list[JobRequirement] = Field(min_length=1, max_length=200)

class IndustryInput(StrictModel):
    descriptions: list[str] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def validate_descriptions(self):
        if any(not item.strip() or len(item) > 12000 for item in self.descriptions):
            raise ValueError("Each job description must contain 1 to 12000 characters.")
        return self

class MatcherInput(StrictModel):
    student_skills: list[str] = Field(default_factory=list, max_length=80)
    jobs: list[JobRequirement] = Field(min_length=1, max_length=100)

class InterviewStart(StrictModel):
    role: str = Field(min_length=1, max_length=120)
    interview_type: Literal["technical", "hr", "mixed"]
    difficulty: Literal["beginner", "intermediate", "advanced"]
    skills: list[str] = Field(default_factory=list, max_length=50)
    question_count: int = Field(default=5, ge=3, le=8)

class InterviewAnswer(StrictModel):
    answer: str = Field(min_length=1, max_length=12000)

class TaskProgress(StrictModel):
    status: Literal["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]

class SkillItem(StrictModel):
    name: str
    category: str
    source: Literal["SELF_DECLARED", "EVIDENCE_LINKED"]
    evidence_ids: list[str] = Field(default_factory=list)
    confidence: float = Field(ge=0, le=1)

class SkillResult(StrictModel):
    skills: list[SkillItem]
    missing_evidence: list[str]
    recommendations: list[str]

class ResumeResult(StrictModel):
    summary: str
    skills: list[str]
    education: list[dict[str, str]]
    projects: list[dict[str, str]]
    experience: list[dict[str, str]]
    certifications: list[str]
    achievements: list[str]

class QuestionsResult(StrictModel):
    questions: list[str]

class EvaluationResult(StrictModel):
    feedback: str
    score: int = Field(ge=0, le=100)
    weak_topics: list[str]

class LearningTaskResult(StrictModel):
    title: str
    description: str
    measurable_outcome: str
    sequence: int = Field(ge=1)

class LearningResult(StrictModel):
    recommended_skills: list[str]
    tasks: list[LearningTaskResult]
    milestones: list[str]

class ExtractedJob(StrictModel):
    skills: list[str]
    role: str

class ExtractedJobs(StrictModel):
    jobs: list[ExtractedJob]

class MatchItem(StrictModel):
    company: str
    role: str
    matching_skills: list[str]
    missing_skills: list[str]
    explanation: str
    recommendations: list[str]

class MatchResult(StrictModel):
    matches: list[MatchItem]
