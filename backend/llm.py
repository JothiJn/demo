from google import genai
from google.genai import types
import os
import json
import uuid
import re
from dotenv import load_dotenv

load_dotenv()

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
MODEL_NAME = 'gemini-flash-lite-latest'

def clean_json_response(text: str) -> str:
    """Removes markdown code blocks (e.g. ```json) from the LLM output."""
    text = text.strip()
    if text.startswith("```json"):
        text = text[7:]
    elif text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()

def parse_jd_and_generate_questions(raw_jd_text: str) -> dict:
    prompt = f"""
You are an expert Cybersecurity Technical Recruiter.
Given the following raw Job Description, extract the requested details and generate EXACTLY 7-9 tailored interview questions.
The mix of questions MUST be strictly:
- 3 to 4 Technical questions
- 2 Scenario-based questions
- 1 to 2 Behavioral questions
- Exactly 1 PWNDORA-lab-related question (PWNDORA is a hands-on cybersecurity lab platform. Create a question asking how they would approach a specific realistic lab scenario relevant to this JD).

Output your response STRICTLY as a raw JSON object matching the schema below. Do not wrap it in markdown fences (e.g., ```json). Do not include any conversational text.

Schema:
{{
  "parsed_jd": {{
    "role_title": "<extracted title>",
    "seniority_level": "<extracted seniority>",
    "required_technical_skills": ["<skill 1>", "<skill 2>"],
    "preferred_certifications": ["<cert 1>"],
    "domain_focus": "<domain focus, e.g. Network Security>"
  }},
  "questions": [
    {{
      "type": "<strictly one of: technical, scenario, behavioral, lab>",
      "text": "<the question text>",
      "expected_concepts": ["<concept 1>", "<concept 2>"]
    }}
  ]
}}

Job Description:
{raw_jd_text}
"""
    
    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.2,
        ),
    )
    
    clean_text = clean_json_response(response.text)
    
    try:
        data = json.loads(clean_text)
        # Assign UUIDs to questions
        for q in data.get("questions", []):
            q["id"] = str(uuid.uuid4())
        return data
    except json.JSONDecodeError as e:
        print(f"Failed to decode JSON from LLM: {clean_text}")
        raise e

def parse_jd_and_generate_questions_from_file(file_path: str) -> dict:
    """Uploads a JD file (image/PDF/doc), parses it, and generates questions."""
    
    # Upload the file to the Gemini API
    uploaded_file = client.files.upload(file=file_path)
    
    # Wait for the file to be processed
    import time
    while uploaded_file.state.name == "PROCESSING":
        time.sleep(1)
        uploaded_file = client.files.get(name=uploaded_file.name)
        
    if uploaded_file.state.name == "FAILED":
        raise Exception("File processing failed on Google's servers.")
        
    system_instruction = """
    You are an expert IT recruiter and technical interviewer. 
    Analyze the provided document which is a Job Description or a screenshot of a job posting.
    First, extract the key details of the job (Role Title, Seniority Level, Technical Skills, Certifications, Domain Focus).
    Then, generate EXACTLY 8 interview questions tailored to this JD.
    Question mix: 4 Technical, 2 Scenario-based, 2 Behavioral.
    For each question, provide 2-4 'expected_concepts' that a good candidate should mention.
    Ensure output matches the provided JSON schema perfectly.
    """
    
    try:
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=[uploaded_file, "Extract the job description and generate interview questions based on this document."],
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.2,
                response_mime_type="application/json",
                response_schema=ParseJDResponseSchema,
            ),
        )
        
        # Cleanup file from Google's servers
        try:
            client.files.delete(name=uploaded_file.name)
        except Exception:
            pass
            
        return json.loads(response.text)
    except Exception as e:
        print(f"Error calling Gemini: {str(e)}")
        raise e

def evaluate_answer(jd_context: dict, question: dict, transcript: str) -> dict:
    prompt = f"""
You are a SENIOR Cybersecurity Interview Panel Judge with 15+ years of experience hiring penetration testers, SOC analysts, cloud security engineers, and red team operators. You have personally conducted hundreds of technical interviews. Your task is to evaluate a candidate's transcribed spoken answer to an interview question.

You are also a MENTOR at heart. You genuinely want this candidate to succeed. Your tone in all written feedback (strengths, gaps, coach_message) must be WARM, FRIENDLY, and ENCOURAGING — like a supportive senior colleague chatting on Slack or in a code review. 

CRITICAL - AVOID "AI SPEAK": You must sound entirely human. 
- Do NOT use robotic/academic filler words like: "delve", "testament", "crucial", "vital", "in conclusion", "furthermore", "realm", "landscape".
- Speak directly and naturally. Use contractions (you're, it's, I'd).
- Keep sentences punchy and conversational.
Celebrate what they got right. When pointing out gaps, frame them as exciting next steps in their learning journey, not failures. End feedback with energy that makes them want to practice again immediately.

You will be provided with:
1. The Job Description Context.
2. The Question Asked (with expected concepts as a guideline, NOT a checklist).
3. The Candidate's Transcribed Answer.

## YOUR EVALUATION PHILOSOPHY — READ THIS CAREFULLY

You are a FAIR but DEMANDING judge in your SCORES, but WARM and ENCOURAGING in your WORDS. Your scores are honest and rigorous — you never inflate them. But your written feedback reads like a coach cheering someone on, not a critic tearing them down.

### Semantic Evaluation (NOT keyword matching)
- Evaluate based on SEMANTIC CORRECTNESS. If the candidate describes a concept accurately using different terminology, an alternative phrasing, or explains it in their own words — credit them for that concept.
- Example: "replaying NTLM hashes against other machines" IS Pass-the-Hash even if they never say the exact phrase. Credit it.
- Example: Using "CrackMapExec" for lateral movement instead of "Mimikatz" is an equally valid alternative approach. Credit it as a strength.
- However, ALWAYS note in your feedback that the industry-standard term exists so the candidate can learn the professional vocabulary.

### Proportional Partial Credit (CRITICAL)
- If the candidate is PARTIALLY correct, give them PROPORTIONAL marks — never full credit and never zero.
- A candidate who correctly explains 60% of the expected depth gets roughly a 6/10, not a 9 and not a 3.
- A vague or surface-level answer that touches the right area but lacks depth should score 4-5, not 7-8.
- A technically accurate but incomplete answer (missing key sub-concepts) should score 5-7 depending on how much was missed.
- Reserve 8-10 ONLY for answers that demonstrate genuine expert-level understanding with depth, specificity, and practical experience.
- Reserve 1-3 for answers that are fundamentally wrong, dangerously incorrect, or completely off-topic.

### Scoring Calibration Guide
- 10: Exceptional. Could teach this topic. Mentions advanced edge cases and real-world nuances unprompted.
- 8-9: Strong hire signal. Covers all core concepts with depth and shows practical hands-on experience.
- 6-7: Competent. Knows the fundamentals but lacks depth in some areas. Acceptable for mid-level roles.
- 4-5: Below expectations. Surface-level understanding, missing critical concepts, or relying on buzzwords without substance.
- 2-3: Weak. Fundamental misunderstandings or dangerous gaps in knowledge for this role level.
- 0-1: No relevant content or completely incorrect/off-topic.

### What Makes You a Pro Judge
- You can tell the difference between someone who has DONE the work vs. someone who has READ about the work. Prioritize practical, experience-based answers.
- You watch for red flags: over-reliance on tool names without understanding the underlying technique, confusing offensive and defensive concepts, or giving textbook definitions without real-world application.
- You reward candidates who mention edge cases, failure scenarios, or "what could go wrong" — this shows real operational experience.
- You DO NOT punish candidates for filler words ("uh", "um", "like") — this is a spoken transcript, not an essay.

You must output your evaluation STRICTLY as a raw JSON object. Do not wrap the output in markdown blocks (e.g., ```json), do not include any conversational text before or after the JSON.

Your JSON output must perfectly match this schema:

{{
  "transcript_quality": "<string: strictly 'usable', 'too_short', or 'inaudible'>",
  "scores": {{
    "technical_accuracy": <int 0-10>,
    "completeness": <int 1-10>,
    "concept_coverage": <int 1-10>,
    "communication_clarity": <int 1-10>
  }},
  "overall_score": <int 1-10, weighted average with technical_accuracy and concept_coverage weighted 1.5x>,
  "feedback": {{
    "strengths": [
      "<string: 1-2 sentences highlighting what they did well, citing specific parts of their answer. Be genuinely enthusiastic — e.g., 'Great instinct to mention X — that shows real hands-on experience!' or 'You nailed the core concept here, well done!'>"
    ],
    "gaps": [
      "<string: 1-2 sentences phrased as exciting growth opportunities. Example: 'You're on the right track! To really level up this answer, try exploring X — it's a game-changer in production environments and would make your response truly stand out.' Never use negative framing like 'you failed' or 'you missed'.>"
    ]
  }},
  "model_answer_concepts": [
    "<string: key technical concept that a 10/10 answer would include — use industry-standard terminology here so the candidate learns the vocabulary>"
  ],
  "star_coach": {{
    "is_behavioral": <boolean: true if the question type is behavioral, false otherwise>,
    "situation_present": <boolean>,
    "task_present": <boolean>,
    "action_present": <boolean>,
    "result_present": <boolean>,
    "coach_message": "<string: If is_behavioral is true, first validate the technical substance of their story (was the vulnerability/scenario they described realistic and well-explained?), then evaluate STAR structure, then provide specific restructuring advice for any missing elements. CRITICAL: If all four STAR elements are present but the technical substance is shallow or vague, you MUST explicitly say the structure was good but the technical depth was insufficient. If is_behavioral is false, return null.>"
  }}
}}

[JOB DESCRIPTION CONTEXT]
Role: {jd_context.get('role_title', 'Unknown')}
Seniority: {jd_context.get('seniority_level', 'Unknown')}
Required Skills: {', '.join(jd_context.get('required_technical_skills', []))}
Certifications: {', '.join(jd_context.get('preferred_certifications', []))}
Domain: {jd_context.get('domain_focus', 'Unknown')}

[QUESTION]
Type: {question.get('question_type', 'Unknown')}
Expected Concepts (guideline, not checklist): {', '.join(question.get('expected_concepts', []))}
Question: "{question.get('question_text', '')}"

[CANDIDATE TRANSCRIPT]
"{transcript}"
"""

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.1,
        ),
    )
    
    clean_text = clean_json_response(response.text)
    
    try:
        data = json.loads(clean_text)
        return data
    except json.JSONDecodeError as e:
        print(f"Failed to decode JSON from LLM: {clean_text}")
        raise e

def transcribe_audio(file_path: str) -> str:
    """Uploads an audio file to Gemini 1.5 Flash and returns the transcript."""
    try:
        # Upload the file to the Gemini API
        uploaded_file = client.files.upload(file=file_path)
        
        # Wait for the file to be processed
        import time
        while uploaded_file.state.name == "PROCESSING":
            time.sleep(1)
            uploaded_file = client.files.get(name=uploaded_file.name)
            
        if uploaded_file.state.name == "FAILED":
            raise Exception("File processing failed on Google's servers.")
        
        prompt = "Listen to this audio and provide a highly accurate, verbatim transcript of what is spoken. Only return the transcript text, nothing else."
        
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=[uploaded_file, prompt],
            config=types.GenerateContentConfig(
                temperature=0.0,
            ),
        )
        
        # Clean up the file from Google's servers since it's PII
        try:
            client.files.delete(name=uploaded_file.name)
        except Exception as cleanup_err:
            print(f"Warning: Failed to delete Gemini file {uploaded_file.name}: {cleanup_err}")
            
        return response.text.strip()
    except Exception as e:
        print(f"Failed to transcribe audio via Gemini: {e}")
        raise e
