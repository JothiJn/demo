import React, { useState, useRef } from 'react';
import styles from './FeedbackDashboard.module.css';
import { ChevronRight, Check, Download, History } from 'lucide-react';

const StarCoachPanel = ({ starCoach }) => {
  if (!starCoach || !starCoach.is_behavioral) return null;

  const elements = [
    { label: 'Situation', present: starCoach.situation_present },
    { label: 'Task', present: starCoach.task_present },
    { label: 'Action', present: starCoach.action_present },
    { label: 'Result', present: starCoach.result_present },
  ];

  return (
    <div className={`liquid-glass ${styles.starCoach}`}>
      <div className={styles.starHeading}>STAR Format Coach</div>
      <div className={styles.starGrid}>
        {elements.map((el) => (
          <div key={el.label} className={`${styles.starElement} ${el.present ? styles.starPresent : styles.starMissing}`}>
            {el.present ? '✔' : '○'} {el.label}
          </div>
        ))}
      </div>
      {starCoach.coach_message && (
        <div className={styles.coachMessage}>
          {starCoach.coach_message}
        </div>
      )}
    </div>
  );
};

const QuestionCard = ({ question, evaluation, index }) => {
  const [isOpen, setIsOpen] = useState(false);

  const typeClass = question.type === 'technical' ? styles.qTypeTechnical
    : question.type === 'behavioral' ? styles.qTypeBehavioral
    : styles.qTypeScenario;

  return (
    <div className={`liquid-glass ${styles.qCard}`} onClick={() => setIsOpen(!isOpen)}>
      <div className={styles.qCardBody}>
        <div className={styles.qCardSignal}>SIGNAL {String(index + 1).padStart(2, '0')}</div>
        <div className={`${styles.qCardType} ${typeClass}`}>{question.type}</div>
        <div className={styles.qCardExcerpt}>
          {isOpen ? question.text : (evaluation?.transcript || question.text)}
        </div>
      </div>

      {/* Bottom bar */}
      <div className={`liquid-glass ${styles.qCardBar}`}>
        <span className={styles.qCardScore}>{evaluation?.overall_score || 0}/10</span>
        <button className={`${styles.qCardChevron} ${isOpen ? styles.qCardChevronOpen : ''}`} onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}>
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Expanded Detail */}
      {isOpen && (
        <div className={styles.qDetail}>
          {/* Transcript */}
          <div>
            <div className={styles.detailLabel}>YOUR ANSWER</div>
            <div className={styles.transcriptText}>"{evaluation?.transcript}"</div>
          </div>

          {/* Strengths */}
          {evaluation?.feedback?.strengths?.length > 0 && (
            <div>
              <div className={styles.detailLabel}>STRENGTHS</div>
              <ul className={styles.feedbackList}>
                {evaluation.feedback.strengths.map((s, i) => (
                  <li key={i} className={styles.strengthItem}>
                    <Check size={14} />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Gaps */}
          {evaluation?.feedback?.gaps?.length > 0 && (
            <div>
              <div className={styles.detailLabel}>GROWTH AREAS</div>
              <ul className={styles.feedbackList}>
                {evaluation.feedback.gaps.map((g, i) => (
                  <li key={i} className={styles.gapItem}>
                    <ChevronRight size={14} />
                    <span>A stronger transmission would also {g.toLowerCase().startsWith('a stronger') ? g.slice(g.indexOf('also') + 5) : g.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Model Answer Concepts */}
          {evaluation?.model_answer_concepts?.length > 0 && (
            <div>
              <div className={styles.detailLabel}>MODEL CONCEPTS</div>
              <div className={styles.conceptsContainer}>
                {evaluation.model_answer_concepts.map((concept, i) => (
                  <span key={i} className={styles.conceptChip}>{concept}</span>
                ))}
              </div>
            </div>
          )}

          {/* STAR Coach */}
          <StarCoachPanel starCoach={evaluation?.star_coach} />
        </div>
      )}
    </div>
  );
};

const FeedbackDashboard = ({ sessionData, onRetry }) => {
  const reportRef = useRef(null);

  // Use mock data if no sessionData is provided (for development)
  const data = sessionData || {
    verdict: 'Consider',
    overall_score: 7,
    reasoning: 'The candidate demonstrated strong foundational knowledge in penetration testing and showed clear communication skills. However, several key concepts related to Active Directory exploitation were missed, and behavioral answers lacked structured delivery using the STAR framework.',
    scores: {
      technical_accuracy: 8,
      completeness: 6,
      concept_coverage: 5,
      communication_clarity: 9,
    },
    questions: [
      { id: 'q-1', type: 'technical', text: 'Explain how you would perform lateral movement in an Active Directory environment after gaining initial access.' },
      { id: 'q-2', type: 'behavioral', text: 'Tell me about a time you found a critical vulnerability but the development team pushed back on fixing it.' },
      { id: 'q-3', type: 'scenario', text: 'You discover a blind SQL injection on an internal dashboard. Walk me through your exploitation and reporting process.' },
    ],
    evaluations: {
      'q-1': {
        transcript: 'So basically after getting initial access, I would try to use tools like Mimikatz to dump credentials...',
        overall_score: 7,
        feedback: { strengths: ['Good mention of Mimikatz and credential dumping.', 'Demonstrated awareness of Kerberos-based attacks.'], gaps: ['Touch on Pass-the-Hash and Pass-the-Ticket attacks specifically.', 'Mention BloodHound for AD enumeration.'] },
        model_answer_concepts: ['Pass-the-Hash', 'Pass-the-Ticket', 'Kerberoasting', 'BloodHound', 'Mimikatz'],
        star_coach: null,
      },
      'q-2': {
        transcript: 'Yeah so one time I was doing a pentest and I found a blind SQL injection...',
        overall_score: 6,
        feedback: { strengths: ['Good technical instinct to create a proof-of-concept.'], gaps: ['Quantify the business impact of the vulnerability.', 'Discuss escalation through proper channels.'] },
        model_answer_concepts: ['Stakeholder Communication', 'Risk Quantification', 'PoC Development'],
        star_coach: { is_behavioral: true, situation_present: true, task_present: false, action_present: true, result_present: false, coach_message: 'Your technical story is solid. However, you skipped the Task and the Result was vague. A stronger close would quantify the outcome.' },
      },
      'q-3': {
        transcript: 'First I would confirm the injection exists by testing different payloads...',
        overall_score: 7,
        feedback: { strengths: ['Methodical approach starting with confirmation.', 'Good emphasis on documentation.'], gaps: ['Discuss specific tools like sqlmap.', 'Mention CVSS scoring.'] },
        model_answer_concepts: ['Time-based Blind SQLi', 'sqlmap', 'CVSS Scoring'],
        star_coach: null,
      },
    },
  };

  const verdictClass = data.verdict?.toLowerCase() === 'hire' ? styles.verdictHire
    : data.verdict?.toLowerCase() === 'consider' ? styles.verdictConsider
    : styles.verdictPass;

  const scorePct = `${(data.overall_score / 10) * 100}%`;

  const handlePrint = () => { window.print(); };

  return (
    <div className={styles.container} ref={reportRef}>

      {/* Verdict Hero */}
      <div className={styles.verdictHero}>
        <h1 className={styles.heroHeading}>
          TRANSMISSION<br />DECODED
        </h1>
        <span className={`${styles.cursiveVerdict} ${verdictClass}`}>
          {data.verdict}.
        </span>
      </div>

      {/* Overall Score */}
      <div className={styles.overallSection}>
        <div className={`liquid-glass ${styles.scoreGauge}`} style={{ '--score-pct': scorePct }}>
          <span className={styles.gaugeValue}>{data.overall_score}</span>
          <span className={styles.gaugeMax}>/10</span>
        </div>
        <p className={styles.reasoningText}>{data.reasoning}</p>
      </div>

      {/* Signal Breakdown Row */}
      <div className={styles.breakdownRow}>
        {[
          { label: 'TECHNICAL ACCURACY', value: data.scores.technical_accuracy },
          { label: 'COMPLETENESS', value: data.scores.completeness },
          { label: 'CONCEPT COVERAGE', value: data.scores.concept_coverage },
          { label: 'COMMUNICATION', value: data.scores.communication_clarity },
        ].map((stat) => (
          <div key={stat.label} className={`liquid-glass ${styles.statCard}`}>
            <div className={styles.statValue}>{stat.value}</div>
            <div className={styles.statBarTrack}>
              <div className={styles.statBarFill} style={{ width: `${stat.value * 10}%` }} />
            </div>
            <div className={styles.statLabel}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Per-Question Grid */}
      <div className={styles.gridHeading}>SIGNAL BREAKDOWN</div>
      <div className={styles.questionGrid}>
        {data.questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            question={q}
            evaluation={data.evaluations[q.id]}
            index={i}
          />
        ))}
      </div>

      {/* Actions */}
      <div className={styles.actions}>
        <button className={styles.downloadBtn} onClick={handlePrint}>
          <Download size={18} />
          DOWNLOAD DECODED REPORT
        </button>
        {onRetry && (
          <button className={styles.retryBtn} onClick={onRetry}>
            <History size={18} />
            NEW TRANSMISSION
          </button>
        )}
      </div>
    </div>
  );
};

export default FeedbackDashboard;
