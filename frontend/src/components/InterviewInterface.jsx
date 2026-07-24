import React, { useState, useCallback } from 'react';
import styles from './InterviewInterface.module.css';
import { useWebSpeech } from '../hooks/useWebSpeech';
import { api } from '../services/api';
import { Settings, MessageSquare, History, HelpCircle, Mic, MicOff, StickyNote, Captions, Send } from 'lucide-react';

const InterviewInterface = ({ sessionId, questions, parsedJd, onComplete }) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [evaluations, setEvaluations] = useState({});
  const [error, setError] = useState(null);
  const [showTranscript, setShowTranscript] = useState(true);

  const totalQuestions = questions.length;
  const currentQuestion = questions[currentQuestionIndex];

  const processAnswer = useCallback(async (spokenTranscript) => {
    if (!spokenTranscript || spokenTranscript.trim().length === 0) {
      setIsAnalyzing(false);
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const evalResult = await api.evaluateAnswer(sessionId, currentQuestion.id, spokenTranscript);

      // We used to block 'too_short' answers here, but in a real interview, 
      // if a candidate says "I don't know", we should just score it a 0 and move on!
      if (evalResult.transcript_quality === 'inaudible') {
        setError("We couldn't hear any words in that recording. Want to try again?");
        setIsAnalyzing(false);
        return;
      }

      // Store the evaluation along with the transcript
      setEvaluations(prev => ({
        ...prev,
        [currentQuestion.id]: {
          ...evalResult,
          transcript: spokenTranscript,
        },
      }));

      // Move to next question or finish
      if (currentQuestionIndex < totalQuestions - 1) {
        setCurrentQuestionIndex(prev => prev + 1);
      } else {
        // All questions answered — build the final feedback data
        const allEvaluations = {
          ...evaluations,
          [currentQuestion.id]: {
            ...evalResult,
            transcript: spokenTranscript,
          },
        };

        // Calculate aggregate scores
        const evalValues = Object.values(allEvaluations);
        const avgScore = (field) => {
          const scores = evalValues.map(e => e.scores?.[field] || 0);
          return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        };

        const overallAvg = evalValues.map(e => e.overall_score || 0);
        const finalOverall = Math.round(overallAvg.reduce((a, b) => a + b, 0) / overallAvg.length);

        let verdict = 'Pass';
        if (finalOverall >= 7) verdict = 'Hire';
        else if (finalOverall >= 5) verdict = 'Consider';

        const feedbackData = {
          verdict,
          overall_score: finalOverall,
          reasoning: evalValues[evalValues.length - 1]?.recommendation?.reasoning ||
            `Based on ${totalQuestions} questions, the candidate achieved an average score of ${finalOverall}/10.`,
          scores: {
            technical_accuracy: avgScore('technical_accuracy'),
            completeness: avgScore('completeness'),
            concept_coverage: avgScore('concept_coverage'),
            communication_clarity: avgScore('communication_clarity'),
          },
          questions: questions,
          evaluations: allEvaluations,
        };

        onComplete(feedbackData);
        return;
      }
    } catch (err) {
      console.error('Evaluation failed:', err);
      setError('Failed to evaluate answer. Click the orb to try again.');
    } finally {
      setIsAnalyzing(false);
    }
  }, [sessionId, currentQuestion, currentQuestionIndex, totalQuestions, evaluations, questions, onComplete]);

  const handleSilence = useCallback(() => {}, []);

  const { isListening, transcript, startListening, stopListening, isSupported, isTranscribing } = useWebSpeech(handleSilence, 3000);

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
    } else {
      setError(null);
      startListening();
    }
  };

  const handleSubmitAnswer = () => {
    if (transcript && transcript.trim().length > 0) {
      stopListening();
      processAnswer(transcript);
    }
  };

  // Determine status label
  const getStatus = () => {
    if (isAnalyzing) return { text: 'DECODING...', className: styles.statusDecoding };
    if (isTranscribing) return { text: 'TRANSCRIBING...', className: styles.statusDecoding };
    if (isListening) return { text: 'LISTENING...', className: styles.statusListening };
    return { text: 'CLICK TO ANSWER', className: styles.statusLabel };
  };

  const status = getStatus();

  return (
    <div className={styles.container}>

      {/* Left Rail — desktop only */}
      <div className={`liquid-glass ${styles.leftRail}`}>
        <button className={styles.railIcon}><Settings size={20} /></button>
        <button className={styles.railIcon}><MessageSquare size={20} /></button>
        <button className={styles.railIcon}><History size={20} /></button>
        <button className={styles.railIcon}><HelpCircle size={20} /></button>
      </div>

      {/* Main Area */}
      <div className={styles.main}>

        {/* Top Bar */}
        <div className={styles.topBar}>
          <div className={styles.topLogo}>PWNDORA</div>

          {/* Progress Pill */}
          <div className={`liquid-glass ${styles.progressPill}`}>
            <span className={styles.progressText}>
              SIGNAL {currentQuestionIndex + 1} OF {totalQuestions}
            </span>
            <div className={styles.dots}>
              {questions.map((_, i) => (
                <div
                  key={i}
                  className={`${styles.dot} ${
                    i < currentQuestionIndex ? styles.dotAnswered :
                    i === currentQuestionIndex ? styles.dotActive :
                    styles.dotRemaining
                  }`}
                />
              ))}
            </div>
          </div>

          <button className={`liquid-glass ${styles.endBtn}`}>END TRANSMISSION</button>
        </div>

        {/* Central Panel */}
        <div className={`liquid-glass ${styles.centralPanel}`}>

          {/* Signal Orb + Status */}
          <div className={styles.orbContainer}>
            <button
              className={`${styles.signalOrb} ${
                isListening ? styles.orbListening :
                isAnalyzing ? styles.orbAnalyzing : ''
              }`}
              onClick={handleMicClick}
              disabled={isAnalyzing || !isSupported}
            >
              {isAnalyzing ? (
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="12" r="10" strokeDasharray="16 16" />
                  <circle cx="12" cy="12" r="5" strokeDasharray="8 8" />
                </svg>
              ) : isListening ? (
                <MicOff size={28} />
              ) : (
                <Mic size={28} />
              )}
            </button>
            <div className={`${styles.statusLabel} ${status.className}`}>
              {status.text}
            </div>
          </div>

          {/* Question Caption Bubble */}
          <div className={`liquid-glass ${styles.questionBubble}`}>
            <div className={styles.questionText}>
              {currentQuestion?.text || 'Loading question...'}
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className={styles.errorBox}>⚠ {error}</div>
          )}

          {/* Live Transcript Bar */}
          {showTranscript && (
            <div className={`liquid-glass ${styles.transcriptBar}`}>
              {isAnalyzing ? (
                <div className={styles.skeletonLoader}>
                  <div className={styles.skeletonLine}></div>
                  <div className={styles.skeletonLine}></div>
                  <div className={styles.skeletonLine}></div>
                </div>
              ) : isTranscribing ? (
                'transcribing audio...'
              ) : (
                <>
                  {transcript || (isListening ? 'start speaking...' : 'click the signal orb to begin')}
                  {isListening && <span style={{ animation: 'blink 1s step-end infinite' }}>▊</span>}
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom Toolbar */}
        <div className={`liquid-glass ${styles.bottomToolbar}`}>
          <button
            className={`${styles.toolbarBtn} ${isListening ? styles.toolbarBtnActive : ''}`}
            onClick={handleMicClick}
            disabled={isAnalyzing || isTranscribing}
          >
            {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            {isListening ? 'STOP' : 'SPEAK'}
          </button>

          {transcript && !isListening && !isAnalyzing && !isTranscribing && (
            <button className={`${styles.toolbarBtn} ${styles.toolbarBtnSubmit}`} onClick={handleSubmitAnswer}>
              <Send size={16} />
              TRANSMIT ANSWER
            </button>
          )}

          <button className={styles.toolbarBtn}><StickyNote size={16} /></button>
          <button
            className={`${styles.toolbarBtn} ${showTranscript ? styles.toolbarBtnActive : ''}`}
            onClick={() => setShowTranscript(!showTranscript)}
          >
            <Captions size={16} />
          </button>
          <button className={styles.toolbarBtn}><HelpCircle size={16} /></button>
        </div>

      </div>
    </div>
  );
};

export default InterviewInterface;
