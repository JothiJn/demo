from pydantic import BaseModel, Field
from typing import List, Optional

# --- POST /api/parse-jd ---

class ParseJDRequest(BaseModel):
    raw_jd_text: str

class ParsedJD(BaseModel):
    role_title: str
    seniority_level: str
    required_technical_skills: List[str]
    preferred_certifications: List[str]
    domain_focus: str

class QuestionSchema(BaseModel):
    id: str
    type: str  # technical, scenario, behavioral, lab
    text: str
    expected_concepts: List[str]

class ParseJDResponse(BaseModel):
    session_id: str
    parsed_jd: ParsedJD
    questions: List[QuestionSchema]

# --- POST /api/evaluate-answer ---

class EvaluateAnswerRequest(BaseModel):
    session_id: str
    question_id: str
    transcript: str

class Scores(BaseModel):
    technical_accuracy: int = Field(ge=0, le=10)
    completeness: int = Field(ge=1, le=10)
    concept_coverage: int = Field(ge=1, le=10)
    communication_clarity: int = Field(ge=1, le=10)

class Feedback(BaseModel):
    strengths: List[str]
    gaps: List[str]

class StarCoach(BaseModel):
    is_behavioral: bool
    situation_present: bool
    task_present: bool
    action_present: bool
    result_present: bool
    coach_message: Optional[str] = None

class EvaluateAnswerResponse(BaseModel):
    transcript_quality: str # "usable", "too_short", "inaudible"
    scores: Optional[Scores] = None
    overall_score: Optional[int] = None
    feedback: Optional[Feedback] = None
    model_answer_concepts: Optional[List[str]] = None
    star_coach: Optional[StarCoach] = None
    recommendation: Optional[dict] = None # For simplicity here, or define Recommendation schema

# --- GET /api/session/{id} ---
# Can reuse components from above and add Answer records.
class AnswerSchema(BaseModel):
    id: str
    question_id: str
    transcript: str
    evaluation_json: str # Stored as string in DB, could be parsed for response

class SessionResponse(BaseModel):
    id: str
    status: str
    raw_jd_text: str
    parsed_jd_json: str
    questions: List[QuestionSchema]
    answers: List[AnswerSchema]
