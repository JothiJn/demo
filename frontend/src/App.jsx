import React, { useState } from 'react';
import LandingPage from './components/LandingPage';
import InterviewInterface from './components/InterviewInterface';
import FeedbackDashboard from './components/FeedbackDashboard';
import './index.css';

function App() {
  const [sessionState, setSessionState] = useState('landing'); // 'landing', 'interview', 'feedback'
  const [sessionId, setSessionId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [parsedJd, setParsedJd] = useState(null);
  const [feedbackData, setFeedbackData] = useState(null);

  const handleStartSession = (data) => {
    // data comes from the real API: { session_id, parsed_jd, questions }
    setSessionId(data.session_id);
    setQuestions(data.questions);
    setParsedJd(data.parsed_jd);
    setSessionState('interview');
  };

  const handleInterviewComplete = (feedback) => {
    setFeedbackData(feedback);
    setSessionState('feedback');
  };

  const handleRetry = () => {
    setSessionId(null);
    setQuestions([]);
    setParsedJd(null);
    setFeedbackData(null);
    setSessionState('landing');
  };

  return (
    <>
      {/* Animated nebula backdrop — shared across all screens */}
      <div className="nebula-bg" />
      {/* Scanline texture overlay */}
      <div className="texture-overlay" />

      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        {sessionState === 'landing' && (
          <LandingPage onStart={handleStartSession} />
        )}
        {sessionState === 'interview' && (
          <InterviewInterface
            sessionId={sessionId}
            questions={questions}
            parsedJd={parsedJd}
            onComplete={handleInterviewComplete}
          />
        )}
        {sessionState === 'feedback' && (
          <FeedbackDashboard sessionData={feedbackData} onRetry={handleRetry} />
        )}
      </div>
    </>
  );
}

export default App;
