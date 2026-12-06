import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';
import WebcamCapture from './WebcamCapture';

const FLASHCARD_DURATION_MS = 10000;

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function StatusPill({ state, detail }) {
  const map = {
    inactive: { title: 'Camera offline', text: 'Ready when you are', tone: 'neutral' },
    detecting: { title: 'Scanning feed', text: 'Looking for an enrolled face', tone: 'live' },
    verifying: { title: 'Verifying identity', text: 'Confirming consistent match (1/2)', tone: 'live' },
    verified: { title: 'Identity verified', text: 'Matched with consent', tone: 'success' },
    unknown: { title: 'Not recognized', text: 'No private context shown', tone: 'warning' },
    ambiguous: { title: 'Match uncertain', text: 'Manual confirmation needed', tone: 'warning' },
    denied: { title: 'Camera blocked', text: 'Permission is required', tone: 'error' },
    error: { title: 'Connection issue', text: 'Check camera or backend', tone: 'error' },
  };
  const item = map[state] || map.inactive;
  return (
    <div className={`status-pill ${item.tone}`}>
      <span className="status-dot" />
      <div>
        <strong>{item.title}</strong>
        <small>{detail || item.text}</small>
      </div>
    </div>
  );
}

function MemoryCard({ person, contextData, similarity, loading, expanded, setExpanded }) {
  const approvedMemories = contextData?.memories || [];
  const topMemories = approvedMemories.slice(0, 3);
  const commitments = approvedMemories.filter((m) => m.category === 'commitment').slice(0, 2);
  const matchLabel =
    typeof similarity === 'number' ? `${(similarity * 100).toFixed(1)}% match` : 'Manual selection';

  return (
    <aside className={`context-card ${expanded ? 'expanded' : ''}`}>
      <div className="context-glow" />
      <div className="person-head">
        <div className="person-avatar">
          {getInitials(person.full_name)}
          <span className="verified-mark">
            <FigmaIcon name="check" size={11} />
          </span>
        </div>
        <div className="person-title">
          <span className="eyebrow">Verified profile</span>
          <h3>{person.full_name}</h3>
          <p>{[person.role, person.organization].filter(Boolean).join(' · ') || 'Consented profile'}</p>
        </div>
        <button
          type="button"
          className="ghost-icon"
          onClick={() => setExpanded(!expanded)}
          aria-label={expanded ? 'Collapse context' : 'Expand context'}
        >
          <FigmaIcon name="expand" size={16} />
        </button>
      </div>

      <div className="trust-row">
        <FigmaIcon name="shield" size={15} />
        <span>{person.consent_given ? 'Consent confirmed' : 'Consent pending'}</span>
        <small>{matchLabel}</small>
      </div>

      {loading && !contextData ? (
        <div className="context-section">
          <div className="section-label">
            <span>Retrieving context</span>
            <small>Loading</small>
          </div>
          <p>Fetching approved memories from SQLite...</p>
        </div>
      ) : topMemories.length === 0 ? (
        <div className="context-section">
          <div className="section-label">
            <span>Trusted context</span>
            <small>Empty</small>
          </div>
          <p>No approved memories recorded yet for {person.full_name}.</p>
        </div>
      ) : (
        <>
          <div className="context-section">
            <div className="section-label">
              <span>Trusted context</span>
              <small>Approved ({approvedMemories.length})</small>
            </div>
            {topMemories.slice(0, expanded ? 3 : 2).map((mem) => (
              <div key={mem.id} style={{ marginTop: '8px' }}>
                <p className="memory-line" style={{ margin: 0 }}>
                  {mem.content}
                </p>
                <span className="placeholder-note">
                  {mem.category} · {mem.memory_date}
                  {mem.source_title ? ` · ${mem.source_title}` : ''}
                </span>
              </div>
            ))}
          </div>

          {expanded && commitments.length > 0 && (
            <div className="context-section commitment">
              <div className="section-label">
                <span>Approved commitment</span>
                <time>{commitments[0].memory_date}</time>
              </div>
              {commitments.map((c) => (
                <p key={c.id}>{c.content}</p>
              ))}
            </div>
          )}
        </>
      )}

      <button type="button" className="context-toggle" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show less' : 'View full context'}
        <FigmaIcon name="arrow" size={15} />
      </button>
    </aside>
  );
}

function TranscriptPanel({ verifiedPerson, onNavigateReview, onSavedSource }) {
  const [active, setActive] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [entries, setEntries] = useState([]);
  const [draftTranscript, setDraftTranscript] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micError, setMicError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedSummary, setSavedSummary] = useState(null);

  const recognitionRef = useRef(null);
  const startTimeRef = useRef(null);
  const sessionMetaRef = useRef(null);
  const lastSegmentRef = useRef('');
  const savedSessionIdsRef = useRef(new Set());

  useEffect(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) setSpeechSupported(false);
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const formatOffset = (ms) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  };

  const appendUniqueSegment = (text) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    if (cleaned.toLowerCase() === lastSegmentRef.current.toLowerCase()) return;
    lastSegmentRef.current = cleaned;
    setEntries((prev) => [
      ...prev,
      {
        time: formatOffset(Date.now() - (startTimeRef.current || Date.now())),
        text: cleaned,
      },
    ]);
  };

  const startSession = async () => {
    setSavedSummary(null);
    setSaveError('');
    setMicError('');
    setReviewing(false);
    setDraftTranscript('');
    setEntries([]);
    lastSegmentRef.current = '';
    setElapsed(0);

    const nowIso = new Date().toISOString();
    const sid = `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    sessionMetaRef.current = {
      session_id: sid,
      started_at: nowIso,
      ended_at: null,
      provider_info: 'browser-speech-api',
    };
    startTimeRef.current = Date.now();

    // Request microphone permission explicitly; immediately release stream so raw audio is never stored
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStream.getTracks().forEach((t) => t.stop());
      } catch {
        setMicError('Microphone permission denied. You can still type transcript notes manually.');
        sessionMetaRef.current.provider_info = 'manual-text';
      }
    }

    setActive(true);

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec && sessionMetaRef.current.provider_info === 'browser-speech-api') {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            if (event.results[i].isFinal) {
              appendUniqueSegment(event.results[i][0].transcript);
            }
          }
        };
        rec.onerror = (event) => {
          if (event?.error === 'not-allowed') {
            setMicError('Microphone permission denied. Use manual note input below.');
          }
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        setSpeechSupported(false);
        sessionMetaRef.current.provider_info = 'manual-text';
      }
    } else if (!SpeechRec) {
      sessionMetaRef.current.provider_info = 'manual-text';
    }
  };

  const stopSession = () => {
    setActive(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (sessionMetaRef.current) {
      sessionMetaRef.current.ended_at = new Date().toISOString();
    }

    const lines = entries.map((e) => e.text);
    if (manualNote.trim()) {
      lines.push(manualNote.trim());
      setManualNote('');
    }
    const combined = lines.join('\n').trim();
    setDraftTranscript(combined);
    setReviewing(true);
  };

  const handleSaveSession = async () => {
    const meta = sessionMetaRef.current;
    if (!meta || !verifiedPerson || !draftTranscript.trim()) return;
    if (savedSessionIdsRef.current.has(meta.session_id)) return;

    setSaving(true);
    setSaveError('');
    try {
      const originalText = entries.map((e) => e.text).join('\n').trim() || draftTranscript.trim();
      const res = await api.saveSession({
        session_id: meta.session_id,
        person_id: verifiedPerson.id,
        session_type: 'speech_transcription',
        started_at: meta.started_at,
        ended_at: meta.ended_at || new Date().toISOString(),
        provider_info: meta.provider_info,
        original_transcript: originalText,
        final_transcript: draftTranscript.trim(),
        auto_extract: true,
      });
      savedSessionIdsRef.current.add(meta.session_id);
      setReviewing(false);
      setDraftTranscript('');
      setEntries([]);
      setSavedSummary({
        count: res.extracted_memories.length,
        personName: verifiedPerson.full_name,
        sessionId: res.session.id,
      });
      if (onSavedSource) await onSavedSource();
    } catch (err) {
      setSaveError(err.message || 'Failed to save session transcript.');
    } finally {
      setSaving(false);
    }
  };

  const addNoteEntry = () => {
    if (!manualNote.trim()) return;
    appendUniqueSegment(manualNote);
    setManualNote('');
  };

  const duration = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;

  return (
    <aside className="transcript-panel">
      <div className="panel-head">
        <div>
          <span className="eyebrow">Conversation layer</span>
          <h2>Live transcript</h2>
        </div>
        <span className="eyebrow" style={{ color: verifiedPerson ? '#73ddb0' : 'var(--muted)' }}>
          {verifiedPerson ? verifiedPerson.full_name : 'No person'}
        </span>
      </div>

      <div className={`mic-state ${active ? 'active' : ''}`}>
        <span className="mic-orb">
          <FigmaIcon name="mic" size={16} />
        </span>
        <div>
          <strong>{active ? 'Recording session' : reviewing ? 'Review transcript' : 'Microphone off'}</strong>
          <small>
            {active
              ? `${duration} · ${speechSupported ? 'Browser speech API' : 'Manual text mode'}`
              : reviewing
              ? 'Edit before saving to SQLite'
              : 'Starts only with your permission'}
          </small>
        </div>
        {active && (
          <span className="sound-bars">
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </div>

      {micError && (
        <p style={{ color: '#f4bd77', fontSize: '10px', margin: '0 0 8px' }}>{micError}</p>
      )}

      {!active && !reviewing && entries.length === 0 && !savedSummary ? (
        <div className="transcript-empty">
          <div className="line-art">
            <span />
            <span />
            <span />
          </div>
          <h3>Capture only what matters.</h3>
          <p>
            Start an explicit session to transcribe speech or capture notes, then review and edit
            before saving.
          </p>
        </div>
      ) : reviewing ? (
        <div className="transcript-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div className="transcript-date">
            Review &amp; edit before saving <span>{sessionMetaRef.current?.session_id}</span>
          </div>
          <textarea
            rows={7}
            value={draftTranscript}
            onChange={(e) => setDraftTranscript(e.target.value)}
            placeholder="No speech captured. Type transcript notes here before saving..."
            style={{
              width: '100%',
              flex: 1,
              background: 'rgba(255,255,255,.04)',
              border: '1px solid var(--line)',
              borderRadius: '6px',
              padding: '10px',
              fontSize: '11px',
              color: 'white',
              lineHeight: 1.6,
            }}
          />
          {!verifiedPerson && (
            <p style={{ color: '#f4bd77', fontSize: '10px', margin: 0 }}>
              Verify or select a person in Manual Fallback before saving this transcript.
            </p>
          )}
          {saveError && (
            <p style={{ color: '#ff7d88', fontSize: '10px', margin: 0 }}>{saveError}</p>
          )}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="primary-button"
              style={{ flex: 1 }}
              disabled={saving || !verifiedPerson || !draftTranscript.trim()}
              onClick={handleSaveSession}
            >
              <FigmaIcon name="check" size={14} />
              {saving ? 'Saving...' : 'Save & extract'}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={() => {
                setReviewing(false);
                setDraftTranscript('');
                setEntries([]);
              }}
            >
              Discard
            </button>
          </div>
        </div>
      ) : (
        <div className="transcript-list">
          <div className="transcript-date">
            Today <span>{active ? 'Live' : 'Saved'}</span>
          </div>
          {entries.map((entry, i) => (
            <div className="transcript-entry highlight" key={i}>
              <time>{entry.time}</time>
              <p>{entry.text}</p>
            </div>
          ))}
          {active && (
            <div style={{ marginTop: '10px', display: 'flex', gap: '6px' }}>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addNoteEntry();
                  }
                }}
                placeholder={
                  speechSupported ? 'Add spoken or typed note...' : 'Type session note...'
                }
                style={{
                  flex: 1,
                  background: 'rgba(255,255,255,.04)',
                  border: '1px solid var(--line)',
                  borderRadius: '5px',
                  padding: '7px 10px',
                  fontSize: '10px',
                  color: 'white',
                }}
              />
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '6px 10px', fontSize: '9px' }}
                onClick={addNoteEntry}
              >
                Add
              </button>
            </div>
          )}

          {savedSummary && (
            <div className="suggestion">
              <span className="suggestion-icon">
                <FigmaIcon name="memory" size={15} />
              </span>
              <div>
                <small>Session saved ({savedSummary.sessionId})</small>
                <p>
                  Persisted transcript and extracted {savedSummary.count} pending memory item(s) for{' '}
                  {savedSummary.personName}.
                </p>
                <button type="button" onClick={onNavigateReview}>
                  Review in Memories <FigmaIcon name="arrow" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {!reviewing && (
        <button
          type="button"
          disabled={saving}
          className={`session-button ${active ? 'stop' : ''}`}
          onClick={active ? stopSession : startSession}
        >
          <FigmaIcon name={active ? 'stop' : 'mic'} size={15} />
          {active ? 'Stop session' : 'Start session'}
        </button>
      )}
      <p className="privacy-caption">
        <FigmaIcon name="shield" size={13} />
        {speechSupported
          ? 'Browser speech API may use an external speech service. Raw audio is never stored.'
          : 'Manual text mode. Raw audio is never stored.'}
      </p>
    </aside>
  );
}

export default function RecognizeView({ persons, onNavigateReview, onSavedSource }) {
  const [cameraState, setCameraState] = useState('inactive');
  const [statusDetail, setStatusDetail] = useState('');
  const [verifiedPerson, setVerifiedPerson] = useState(null);
  const [flashcardVisible, setFlashcardVisible] = useState(false);
  const [similarity, setSimilarity] = useState(null);
  const [contextData, setContextData] = useState(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [manualPersonId, setManualPersonId] = useState('');
  const [clock, setClock] = useState(() => new Date().toTimeString().slice(0, 8));

  const consecutiveMatchRef = useRef({ personId: null, count: 0 });
  const missedPollsRef = useRef(0);
  const activeEventPersonIdRef = useRef(null);
  const flashcardTimerRef = useRef(null);
  const manualSelectRef = useRef(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toTimeString().slice(0, 8));
    }, 1000);
    return () => {
      window.clearInterval(id);
      if (flashcardTimerRef.current) {
        window.clearTimeout(flashcardTimerRef.current);
      }
    };
  }, []);

  const clearFlashcardTimer = useCallback(() => {
    if (flashcardTimerRef.current) {
      window.clearTimeout(flashcardTimerRef.current);
      flashcardTimerRef.current = null;
    }
  }, []);

  const triggerFlashcardForEvent = useCallback(
    async (person, matchSimilarity) => {
      const pid = person.id;
      // Only trigger once per continuous detection event
      if (activeEventPersonIdRef.current === pid) {
        return;
      }

      activeEventPersonIdRef.current = pid;
      setVerifiedPerson(person);
      setSimilarity(matchSimilarity);
      setExpanded(false);
      setFlashcardVisible(true);

      clearFlashcardTimer();
      flashcardTimerRef.current = window.setTimeout(() => {
        setFlashcardVisible(false);
        flashcardTimerRef.current = null;
      }, FLASHCARD_DURATION_MS);

      setLoadingContext(true);
      try {
        const ctx = await api.retrieveContext(pid);
        setContextData(ctx);
      } catch (err) {
        setStatusDetail(err.message || 'Failed to retrieve context.');
      } finally {
        setLoadingContext(false);
      }
    },
    [clearFlashcardTimer]
  );

  const resetDetectionEvent = useCallback(() => {
    consecutiveMatchRef.current = { personId: null, count: 0 };
    missedPollsRef.current = 0;
    activeEventPersonIdRef.current = null;
    clearFlashcardTimer();
    setFlashcardVisible(false);
    setVerifiedPerson(null);
    setSimilarity(null);
    setContextData(null);
  }, [clearFlashcardTimer]);

  const handleCameraStateChange = useCallback(
    (active, errorType) => {
      if (active) {
        setManualPersonId('');
        resetDetectionEvent();
        setCameraState('detecting');
        setStatusDetail('Looking for an enrolled face');
      } else {
        resetDetectionEvent();
        setCameraState(errorType || 'inactive');
        setStatusDetail('');
      }
    },
    [resetDetectionEvent]
  );

  const handleAutoFrame = useCallback(
    async (blob) => {
      try {
        const res = await api.recognizeFace(blob);

        if (res.matched && res.person) {
          missedPollsRef.current = 0;
          const pid = res.person.id;

          if (consecutiveMatchRef.current.personId === pid) {
            consecutiveMatchRef.current.count += 1;
          } else {
            consecutiveMatchRef.current = { personId: pid, count: 1 };
          }

          if (consecutiveMatchRef.current.count < 2) {
            setCameraState('verifying');
            setStatusDetail('Confirming consistent match (1/2)');
            return;
          }

          setCameraState('verified');
          setStatusDetail(`Matched · ${res.person.full_name}`);
          await triggerFlashcardForEvent(res.person, res.similarity ?? null);
          return;
        }

        // Debounce temporary recognition failures / frame flickering before ending an active event
        consecutiveMatchRef.current = { personId: null, count: 0 };
        if (activeEventPersonIdRef.current !== null) {
          missedPollsRef.current += 1;
          if (missedPollsRef.current < 2) {
            return;
          }
        }

        resetDetectionEvent();
        if (res.status === 'no_face') {
          setCameraState('detecting');
          setStatusDetail('No face in frame');
        } else if (res.status === 'ambiguous') {
          setCameraState('ambiguous');
          setStatusDetail(res.reason);
        } else {
          setCameraState('unknown');
          setStatusDetail(res.reason);
        }
      } catch (err) {
        consecutiveMatchRef.current = { personId: null, count: 0 };
        missedPollsRef.current += 1;
        if (activeEventPersonIdRef.current === null || missedPollsRef.current >= 2) {
          resetDetectionEvent();
          setCameraState('error');
          setStatusDetail(err.message || 'Network error during recognition');
        }
      }
    },
    [resetDetectionEvent, triggerFlashcardForEvent]
  );

  const handlePhotoUpload = useCallback(
    async (blob) => {
      setManualPersonId('');
      resetDetectionEvent();
      setCameraState('verifying');
      setStatusDetail('Analyzing uploaded photo...');
      try {
        const res = await api.recognizeFace(blob);
        if (res.matched && res.person) {
          setCameraState('verified');
          setStatusDetail(`Matched · ${res.person.full_name}`);
          await triggerFlashcardForEvent(res.person, res.similarity ?? null);
        } else {
          resetDetectionEvent();
          setCameraState(res.status === 'ambiguous' ? 'ambiguous' : 'unknown');
          setStatusDetail(res.reason);
        }
      } catch (err) {
        resetDetectionEvent();
        setCameraState('error');
        setStatusDetail(err.message || 'Photo analysis failed');
      }
    },
    [resetDetectionEvent, triggerFlashcardForEvent]
  );

  const handleManualSelect = async (e) => {
    const pid = e.target.value;
    setManualPersonId(pid);
    resetDetectionEvent();
    if (!pid) {
      setCameraState('inactive');
      setStatusDetail('');
      return;
    }
    const person = persons.find((p) => p.id === pid) || null;
    if (!person) return;
    setCameraState('verified');
    setStatusDetail(`Manual · ${person.full_name}`);
    await triggerFlashcardForEvent(person, null);
  };

  return (
    <main className="camera-page">
      <div className="workspace-intro">
        <div>
          <span className="eyebrow">Live workspace</span>
          <h1>
            Never lose the <em>context.</em>
          </h1>
        </div>
        <div className="workspace-tools">
          <label>
            Manual fallback
            <select ref={manualSelectRef} value={manualPersonId} onChange={handleManualSelect}>
              <option value="">— Select profile —</option>
              {persons.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.full_name} {p.role ? `(${p.role})` : ''}
                </option>
              ))}
            </select>
          </label>
          <span className="secure-label">
            <FigmaIcon name="shield" size={15} />
            Privacy protected
          </span>
        </div>
      </div>

      <div className="workspace-grid">
        <WebcamCapture
          variant="figma"
          autoRecognize={true}
          intervalMs={2500}
          onAutoFrame={handleAutoFrame}
          onCapture={handlePhotoUpload}
          onCameraStateChange={handleCameraStateChange}
        >
          {({ cameraActive, cameraError, resolution, startCamera, handleFileUpload }) => (
            <>
              <div className="camera-top">
                <StatusPill state={cameraState} detail={statusDetail} />
                <div className="camera-meta">
                  <span>{cameraActive ? 'LIVE WEBCAM' : 'STANDBY'}</span>
                  <span>{resolution}</span>
                  <span className="rec-time">{clock}</span>
                </div>
              </div>

              {cameraState === 'verifying' && (
                <div className="verify-overlay">
                  <span className="verify-ring">
                    <i />
                  </span>
                  <small>Comparing enrolled profiles</small>
                </div>
              )}

              {cameraState === 'unknown' && (
                <div className="unknown-card">
                  <FigmaIcon name="shield" size={18} />
                  <div>
                    <b>Person not recognized</b>
                    <span>{statusDetail || 'Private context remains hidden.'}</span>
                  </div>
                </div>
              )}

              {cameraState === 'ambiguous' && (
                <div className="unknown-card ambiguous">
                  <FigmaIcon name="users" size={18} />
                  <div>
                    <b>Match uncertain</b>
                    <span>{statusDetail || 'Choose manually to continue.'}</span>
                    <button type="button" onClick={() => manualSelectRef.current?.focus()}>
                      Select identity
                    </button>
                  </div>
                </div>
              )}

              {flashcardVisible && verifiedPerson && (
                <MemoryCard
                  person={verifiedPerson}
                  contextData={contextData}
                  similarity={similarity}
                  loading={loadingContext}
                  expanded={expanded}
                  setExpanded={setExpanded}
                />
              )}

              {!cameraActive && !flashcardVisible && (
                <div className="camera-empty">
                  <span className="empty-icon">
                    <FigmaIcon name={cameraState === 'denied' ? 'shield' : 'camera'} size={23} />
                  </span>
                  <span className="eyebrow">
                    {cameraState === 'inactive' ? 'Private by design' : 'Attention needed'}
                  </span>
                  <h2>
                    {cameraState === 'denied'
                      ? 'Camera permission is blocked'
                      : cameraState === 'error'
                      ? 'We couldn’t connect'
                      : 'Begin with the camera'}
                  </h2>
                  <p>
                    {cameraError ||
                      'Recognition runs locally against consenting profiles. Private context remains hidden until identity is verified.'}
                  </p>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button type="button" className="primary-button" onClick={startCamera}>
                      <FigmaIcon name="camera" size={15} />
                      {cameraState === 'inactive' ? 'Start camera' : 'Try again'}
                    </button>
                    <label className="secondary-button" style={{ cursor: 'pointer' }}>
                      <FigmaIcon name="upload" size={14} />
                      Upload photo
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                </div>
              )}
            </>
          )}
        </WebcamCapture>

        <TranscriptPanel
          verifiedPerson={verifiedPerson}
          onNavigateReview={onNavigateReview}
          onSavedSource={onSavedSource}
        />
      </div>
    </main>
  );
}
