from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
import shutil
import os
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import uuid
import json

import models
import schemas
from database import engine, get_db

# Create DB tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="PWNDORA InterviewAI API")

# Setup CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # For dev
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"status": "ok", "message": "PWNDORA InterviewAI Backend is running."}

# --- Real LLM Endpoints ---
import llm

@app.post("/api/parse-jd", response_model=schemas.ParseJDResponse)
def parse_jd(request: schemas.ParseJDRequest, db: Session = Depends(get_db)):
    # Call Gemini to parse JD and generate questions
    try:
        llm_response = llm.parse_jd_and_generate_questions(request.raw_jd_text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM Error: {str(e)}")

    # Create a real session in DB
    new_session = models.Session(
        raw_jd_text=request.raw_jd_text,
        parsed_jd_json=json.dumps(llm_response.get("parsed_jd", {}))
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    questions_response = []
    # Store mocked questions in DB for now
    for q_data in llm_response.get("questions", []):
        db_question = models.Question(
            id=q_data["id"],
            session_id=new_session.id,
            question_type=q_data["type"],
            question_text=q_data["text"],
            expected_concepts_json=json.dumps(q_data.get("expected_concepts", []))
        )
        db.add(db_question)
        
        questions_response.append(schemas.QuestionSchema(
            id=q_data["id"],
            type=q_data["type"],
            text=q_data["text"],
            expected_concepts=q_data.get("expected_concepts", [])
        ))
    
    db.commit()

    return schemas.ParseJDResponse(
        session_id=new_session.id,
        parsed_jd=schemas.ParsedJD(**llm_response.get("parsed_jd", {})),
        questions=questions_response
    )

@app.post("/api/parse-jd-file", response_model=schemas.ParseJDResponse)
async def parse_jd_file(jd_file: UploadFile = File(...), db: Session = Depends(get_db)):
    # Save the uploaded file temporarily
    temp_file_path = f"temp_{uuid.uuid4()}_{jd_file.filename}"
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(jd_file.file, buffer)
            
        # Call Gemini to parse JD and generate questions from the file
        llm_response = llm.parse_jd_and_generate_questions_from_file(temp_file_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM Error: {str(e)}")
    finally:
        # Clean up the temp file
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)

    # Create a real session in DB
    new_session = models.Session(
        raw_jd_text=f"[Uploaded File: {jd_file.filename}]",
        parsed_jd_json=json.dumps(llm_response.get("parsed_jd", {}))
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    questions_response = []
    # Store mocked questions in DB for now
    for q_data in llm_response.get("questions", []):
        db_question = models.Question(
            id=q_data["id"],
            session_id=new_session.id,
            question_type=q_data["type"],
            question_text=q_data["text"],
            expected_concepts_json=json.dumps(q_data.get("expected_concepts", []))
        )
        db.add(db_question)
        
        questions_response.append(schemas.QuestionSchema(
            id=q_data["id"],
            type=q_data["type"],
            text=q_data["text"],
            expected_concepts=q_data.get("expected_concepts", [])
        ))
    
    db.commit()

    return schemas.ParseJDResponse(
        session_id=new_session.id,
        parsed_jd=schemas.ParsedJD(**llm_response.get("parsed_jd", {})),
        questions=questions_response
    )

@app.post("/api/evaluate-answer", response_model=schemas.EvaluateAnswerResponse)
def evaluate_answer(request: schemas.EvaluateAnswerRequest, db: Session = Depends(get_db)):
    # Fetch context from DB
    db_session = db.query(models.Session).filter(models.Session.id == request.session_id).first()
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")
        
    db_question = db.query(models.Question).filter(models.Question.id == request.question_id).first()
    if not db_question:
        raise HTTPException(status_code=404, detail="Question not found")
        
    jd_context = json.loads(db_session.parsed_jd_json)
    question_context = {
        "question_type": db_question.question_type,
        "question_text": db_question.question_text,
        "expected_concepts": json.loads(db_question.expected_concepts_json)
    }
    
    # Real LLM evaluation
    try:
        eval_data = llm.evaluate_answer(jd_context, question_context, request.transcript)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM Error: {str(e)}")

    # Save to DB
    new_answer = models.Answer(
        question_id=request.question_id,
        transcript=request.transcript,
        evaluation_json=json.dumps(eval_data)
    )
    db.add(new_answer)
    db.commit()

    # We can just return the raw eval_data since FastAPI+Pydantic will validate and map it
    return eval_data

@app.get("/api/session/{session_id}", response_model=schemas.SessionResponse)
def get_session(session_id: str, db: Session = Depends(get_db)):
    db_session = db.query(models.Session).filter(models.Session.id == session_id).first()
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    questions = []
    answers = []
    for q in db_session.questions:
        questions.append(schemas.QuestionSchema(
            id=q.id,
            type=q.question_type,
            text=q.question_text,
            expected_concepts=json.loads(q.expected_concepts_json) if q.expected_concepts_json else []
        ))
        for a in q.answers:
            answers.append(schemas.AnswerSchema(
                id=a.id,
                question_id=a.question_id,
                transcript=a.transcript,
                evaluation_json=a.evaluation_json
            ))

    return schemas.SessionResponse(
        id=db_session.id,
        status=db_session.status,
        raw_jd_text=db_session.raw_jd_text,
        parsed_jd_json=db_session.parsed_jd_json,
        questions=questions,
        answers=answers
    )

@app.post("/api/transcribe")
async def transcribe_audio_endpoint(audio_file: UploadFile = File(...)):
    # Save the uploaded file temporarily
    temp_file_path = f"temp_{uuid.uuid4()}_{audio_file.filename}"
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(audio_file.file, buffer)
            
        # Send to Gemini for transcription
        transcript = llm.transcribe_audio(temp_file_path)
        
        return {"transcript": transcript}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription Error: {str(e)}")
    finally:
        # Clean up the temp file
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)
