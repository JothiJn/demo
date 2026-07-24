from sqlalchemy import Column, String, Integer, Text, ForeignKey, DateTime
from sqlalchemy.orm import relationship
import uuid
from datetime import datetime
from database import Base

def generate_uuid():
    return str(uuid.uuid4())

class Session(Base):
    __tablename__ = "sessions"

    id = Column(String, primary_key=True, default=generate_uuid)
    schema_version = Column(Integer, default=1)
    raw_jd_text = Column(Text)
    parsed_jd_json = Column(Text)  # Store JSON as string
    status = Column(String, default="active")
    final_verdict = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    questions = relationship("Question", back_populates="session", cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"

    id = Column(String, primary_key=True, default=generate_uuid)
    session_id = Column(String, ForeignKey("sessions.id"))
    question_type = Column(String) # technical, behavioral, scenario, lab
    question_text = Column(Text)
    expected_concepts_json = Column(Text) # Store JSON as string

    session = relationship("Session", back_populates="questions")
    answers = relationship("Answer", back_populates="question", cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"

    id = Column(String, primary_key=True, default=generate_uuid)
    question_id = Column(String, ForeignKey("questions.id"))
    transcript = Column(Text)
    evaluation_json = Column(Text) # Store JSON as string

    question = relationship("Question", back_populates="answers")
