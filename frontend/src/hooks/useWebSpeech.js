import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';

export const useWebSpeech = (onSilence, silenceTimeoutMs = 3000) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isSupported, setIsSupported] = useState(true);
  const [isFallbackMode, setIsFallbackMode] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const silenceTimerRef = useRef(null);
  
  // For fallback silence detection (basic volume threshold)
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const microphoneRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    // Check for native SpeechRecognition support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      setIsFallbackMode(false);
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          currentTranscript += event.results[i][0].transcript;
        }
        setTranscript(prev => {
          let final = '';
          let interim = '';
          for (let i = 0; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript + ' ';
            } else {
              interim += event.results[i][0].transcript;
            }
          }
          return final + interim;
        });

        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          stopListening();
          if (onSilence) onSilence();
        }, silenceTimeoutMs);
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        if (event.error === 'network' || event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
          console.warn("Native speech API failed. Switching to robust fallback mode.");
          setIsFallbackMode(true);
          stopListening();
          // Automatically try to start the fallback mode since the user already clicked
          setTimeout(() => {
            startFallbackRecording();
          }, 100);
        } else if (event.error !== 'no-speech') {
          stopListening();
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        clearTimeout(silenceTimerRef.current);
      };

      recognitionRef.current = recognition;
    } else {
      // Browser does not support SpeechRecognition. Enable Fallback Mode.
      setIsFallbackMode(true);
    }

    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      clearTimeout(silenceTimerRef.current);
      cancelAnimationFrame(animationFrameRef.current);
    };
  }, [onSilence, silenceTimeoutMs]);

  // --- Fallback Mode Logic (MediaRecorder + AudioContext for silence detection) ---
  const checkSilenceFallback = useCallback(() => {
    if (!analyserRef.current || !isListening) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(dataArray);
    
    // Calculate average volume
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sum += dataArray[i];
    }
    const average = sum / dataArray.length;

    // Threshold for speaking vs silence (adjust as needed, usually ~10-20)
    if (average > 15) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        stopListening();
        if (onSilence) onSilence();
      }, silenceTimeoutMs);
    }

    animationFrameRef.current = requestAnimationFrame(checkSilenceFallback);
  }, [isListening, onSilence, silenceTimeoutMs]);

  const startFallbackRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        // When recording stops, compile the blob and send to backend
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        
        // Stop all tracks to release mic light
        stream.getTracks().forEach(track => track.stop());
        
        setIsTranscribing(true);
        try {
          const result = await api.transcribeAudio(audioBlob);
          setTranscript(result.transcript);
        } catch (err) {
          console.error("Fallback transcription failed:", err);
          setTranscript("Error: Could not transcribe audio.");
        } finally {
          setIsTranscribing(false);
        }
      };

      // Set up AudioContext for silence detection
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      microphoneRef.current = audioContextRef.current.createMediaStreamSource(stream);
      microphoneRef.current.connect(analyserRef.current);
      
      mediaRecorderRef.current.start();
      setIsListening(true);
      
      // Start checking for silence
      checkSilenceFallback();
      
      // Initial silence timer just in case they never speak
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        stopListening();
        if (onSilence) onSilence();
      }, silenceTimeoutMs);

    } catch (err) {
      console.error("Error accessing microphone for fallback:", err);
      setIsSupported(false); // They likely denied permissions
    }
  };

  // --- Public Methods ---
  const startListening = useCallback(() => {
    setTranscript('');
    if (isFallbackMode) {
      startFallbackRecording();
    } else {
      if (!isSupported || !recognitionRef.current) return;
      try {
        recognitionRef.current.start();
        setIsListening(true);
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          stopListening();
          if (onSilence) onSilence();
        }, silenceTimeoutMs);
      } catch (e) {
        console.error("Could not start native recognition", e);
      }
    }
  }, [isSupported, isFallbackMode, onSilence, silenceTimeoutMs]);

  const stopListening = useCallback(() => {
    setIsListening(false);
    clearTimeout(silenceTimerRef.current);
    cancelAnimationFrame(animationFrameRef.current);

    if (isFallbackMode && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  }, [isFallbackMode]);

  return {
    isListening,
    transcript,
    startListening,
    stopListening,
    isSupported,
    isFallbackMode,
    isTranscribing // True while the backend is processing the audio blob
  };
};
