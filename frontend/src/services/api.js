const API_BASE_URL = 'http://localhost:8000';
const DEFAULT_TIMEOUT_MS = 120000; // 120 seconds — Gemini needs time to parse JD + generate 8 structured questions

const fetchWithTimeout = async (url, options = {}) => {
  const { timeout = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    if (error.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    if (error.message.includes('Failed to fetch')) {
      throw new Error('Network error. The server might be down or unreachable.');
    }
    throw error;
  }
};

export const api = {
  async parseJD(rawJdText) {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/parse-jd`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_jd_text: rawJdText }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Server error: ${response.status}`);
    }

    return response.json();
  },

  async parseJDFile(file) {
    const formData = new FormData();
    formData.append('jd_file', file);

    const response = await fetchWithTimeout(`${API_BASE_URL}/api/parse-jd-file`, {
      method: 'POST',
      body: formData,
      // Browser sets multipart/form-data automatically
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Server error: ${response.status}`);
    }

    return response.json();
  },

  async evaluateAnswer(sessionId, questionId, transcript) {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/evaluate-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        question_id: questionId,
        transcript: transcript,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Server error: ${response.status}`);
    }

    return response.json();
  },

  async transcribeAudio(audioBlob) {
    const formData = new FormData();
    formData.append('audio_file', audioBlob, 'recording.webm');

    const response = await fetchWithTimeout(`${API_BASE_URL}/api/transcribe`, {
      method: 'POST',
      body: formData,
      // Note: Do not set Content-Type header when sending FormData, 
      // the browser will automatically set it to multipart/form-data with the correct boundary
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Transcription failed: ${response.status}`);
    }

    return response.json();
  },

  async getSession(sessionId) {
    const response = await fetchWithTimeout(`${API_BASE_URL}/api/session/${sessionId}`);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Server error: ${response.status}`);
    }

    return response.json();
  },
};
