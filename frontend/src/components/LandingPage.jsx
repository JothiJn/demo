import React, { useState, useRef, useEffect } from 'react';
import styles from './LandingPage.module.css';
import { api } from '../services/api';
import { Settings, History, HelpCircle, Download } from 'lucide-react';

const LandingPage = ({ onStart }) => {
  const [jdText, setJdText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const fileInputRef = useRef(null);

  // Clean up preview URLs to avoid memory leaks
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (file) => {
    if (!file) return;
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const onDragOver = (e) => {
    e.preventDefault();
    setIsDragActive(true);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    setIsDragActive(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handlePaste = (e) => {
    if (e.clipboardData.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      handleFileSelect(e.clipboardData.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStart = async () => {
    if (!selectedFile && !jdText.trim()) return;
    setIsParsing(true);
    setError(null);

    try {
      let data;
      if (selectedFile) {
        data = await api.parseJDFile(selectedFile);
      } else {
        data = await api.parseJD(jdText);
      }
      onStart(data);
    } catch (err) {
      console.error('Failed to parse JD:', err);
      setError(err.message || 'Failed to connect to the server. Please ensure the backend is running.');
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.logo}>PWNDORA INTERVIEWAI</div>
        <div className={styles.headerIcons}>
          <button className={`liquid-glass ${styles.iconBtn}`}><Settings size={18} /></button>
          <button className={`liquid-glass ${styles.iconBtn}`}><History size={18} /></button>
          <button className={`liquid-glass ${styles.iconBtn}`}><HelpCircle size={18} /></button>
        </div>
      </div>

      {/* Hero Heading */}
      <div className={styles.heroBlock}>
        <h1 className={styles.heading}>
          Decode the<br />signal before<br />the interview
        </h1>
        <span className={styles.cursiveOverlay}>no static allowed</span>
        <p className={styles.subtext}>
          Paste a job description. We'll decode the role, the required signal, and generate a live transmission.
        </p>
      </div>

      {/* Form Card */}
      <div className={`liquid-glass ${styles.formCard}`}>
        <label className={styles.label}>Target Signal</label>

        {selectedFile ? (
          <div className={`liquid-glass ${styles.filePreviewContainer}`}>
            {previewUrl ? (
              <img src={previewUrl} alt="JD Preview" className={styles.imagePreview} />
            ) : (
              <div className={styles.fileInfo}>
                <Download size={18} />
                <span>{selectedFile.name}</span>
              </div>
            )}
            <button className={styles.removeFileBtn} onClick={handleRemoveFile} title="Remove file">
              ✕
            </button>
          </div>
        ) : (
          <>
            <div
              className={`${styles.dropzone} ${isDragActive ? styles.dropzoneActive : ''}`}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <Download size={28} className={styles.dropzoneIcon} />
              <p>Drag a job description here, or click to browse local folders</p>
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e.target.files[0])}
                accept="image/*,application/pdf,.doc,.docx,text/plain"
              />
            </div>

            <div className={styles.orDivider}>OR PASTE TEXT BELOW</div>

            <textarea
              id="jd-input"
              className={styles.textarea}
              placeholder="Paste job description text or Ctrl+V to paste a screenshot..."
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              onPaste={handlePaste}
              disabled={isParsing}
            />
          </>
        )}

        {error && (
          <div className={styles.errorBox}>⚠ {error}</div>
        )}

        <div className={styles.disclaimer}>
          <HelpCircle size={16} className={styles.disclaimerIcon} />
          <div className={styles.disclaimerText}>
            <strong>Privacy Notice:</strong> Your voice answers are transcribed locally in your browser and sent securely to an AI model for scoring. Nothing is stored permanently beyond this active session.
          </div>
        </div>

        <button
          className={styles.startButton}
          onClick={handleStart}
          disabled={isParsing || (!jdText.trim() && !selectedFile)}
        >
          {isParsing ? 'DECODING SIGNAL...' : 'BEGIN TRANSMISSION'}
        </button>
      </div>
    </div>
  );
};

export default LandingPage;
