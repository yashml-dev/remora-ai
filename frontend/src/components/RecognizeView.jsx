import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';
import WebcamCapture from './WebcamCapture';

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
  const [elapsed, setElapsed] = useState(0);
  const [entries, setEntries] = useState([]);
  const [manualNote, setManualNote] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSummary, setSavedSummary] = useState(null);
  const recognitionRef = useRef(null);
  const startTimeRef = useRef(null);

  useEffect(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) setSpeechSupported(false);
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

  const startSession = () => {
    setSavedSummary(null);
    setEntries([]);
    setElapsed(0);
    startTimeRef.current = Date.now();
    setActive(true);

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'en-US';
        rec.onresult = (event) => {
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            if (event.results[i].isFinal) {
              const text = event.results[i][0].transcript.trim();
              if (text) {
                setEntries((prev) => [
                  ...prev,
                  {
                    time: formatOffset(Date.now() - (startTimeRef.current || Date.now())),
                    text,
                  },
                ]);
              }
            }
          }
        };
        rec.onerror = () => {
          // Keep session active so manual note capture still works
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        setSpeechSupported(false);
      }
    }
  };

  const stopSession = async () => {
    setActive(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const combinedLines = [...entries.map((e) => e.text)];
    if (manualNote.trim()) combinedLines.push(manualNote.trim());
    const fullText = combinedLines.join('\n').trim();

    if (fullText && verifiedPerson) {
      setSaving(true);
      try {
        const today = new Date().toISOString().slice(0, 10);
        const res = await api.ingestSource({
          person_id: verifiedPerson.id,
          title: `Live session · ${today}`,
          source_type: 'transcript',
          interaction_date: today,
          raw_content: fullText,
          auto_extract: true,
        });
        setManualNote('');
        setSavedSummary({
          count: res.extracted_memories.length,
          personName: verifiedPerson.full_name,
        });
        if (onSavedSource) await onSavedSource();
      } catch {
        // keep entries visible so user doesn't lose text
      } finally {
        setSaving(false);
      }
    }
  };

  const addNoteEntry = () => {
    if (!manualNote.trim()) return;
    setEntries((prev) => [
      ...prev,
      {
        time: formatOffset(Date.now() - (startTimeRef.current || Date.now())),
        text: manualNote.trim(),
      },
    ]);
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
          <strong>{active ? 'Session active' : 'Microphone off'}</strong>
          <small>
            {active
              ? `${duration} · ${speechSupported ? 'Listening via Web Speech API' : 'Text note mode'}`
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

      {!active && entries.length === 0 && !savedSummary ? (
        <div className="transcript-empty">
          <div className="line-art">
            <span />
            <span />
            <span />
          </div>
          <h3>Capture only what matters.</h3>
          <p>
            Start an explicit session to transcribe speech or capture notes for the verified
            person, then review extracted memories before saving.
          </p>
        </div>
      ) : (
        <div className="transcript-list">
          <div className="transcript-date">
            Today <span>{active ? 'Live' : 'Captured'}</span>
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
                <small>Extracted for review</small>
                <p>
                  Saved {savedSummary.count} candidate memory item(s) for {savedSummary.personName}.
                </p>
                <button type="button" onClick={onNavigateReview}>
                  Review in Memories <FigmaIcon name="arrow" size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        className={`session-button ${active ? 'stop' : ''}`}
        onClick={active ? stopSession : startSession}
      >
        <FigmaIcon name={active ? 'stop' : 'mic'} size={15} />
        {saving ? 'Saving session...' : active ? 'Stop session' : 'Start session'}
      </button>
      <p className="privacy-caption">
        <FigmaIcon name="shield" size={13} /> Audio is processed only during an active session.
      </p>
    </aside>
  );
}

export default function RecognizeView({ persons, onNavigateReview, onSavedSource }) {
  const [cameraState, setCameraState] = useState('inactive');
  const [statusDetail, setStatusDetail] = useState('');
  const [bbox, setBbox] = useState(null);
  const [verifiedPerson, setVerifiedPerson] = useState(null);
  const [similarity, setSimilarity] = useState(null);
  const [contextData, setContextData] = useState(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [manualPersonId, setManualPersonId] = useState('');
  const [clock, setClock] = useState(() => new Date().toTimeString().slice(0, 8));

  const consecutiveMatchRef = useRef({ personId: null, count: 0 });
  const activePersonIdRef = useRef(null);
  const manualSelectRef = useRef(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toTimeString().slice(0, 8));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const fetchAndSetContext = useCallback(async (personId) => {
    setLoadingContext(true);
    try {
      const ctx = await api.retrieveContext(personId);
      setContextData(ctx);
    } catch (err) {
      setCameraState('error');
      setStatusDetail(err.message || 'Failed to retrieve context.');
    } finally {
      setLoadingContext(false);
    }
  }, []);

  const clearVerifiedContext = useCallback(() => {
    consecutiveMatchRef.current = { personId: null, count: 0 };
    activePersonIdRef.current = null;
    setVerifiedPerson(null);
    setSimilarity(null);
    setContextData(null);
  }, []);

  const handleCameraStateChange = useCallback(
    (active, errorType) => {
      setBbox(null);
      if (active) {
        setManualPersonId('');
        clearVerifiedContext();
        setCameraState('detecting');
        setStatusDetail('Looking for an enrolled face');
      } else {
        clearVerifiedContext();
        setCameraState(errorType || 'inactive');
        setStatusDetail('');
      }
    },
    [clearVerifiedContext]
  );

  const handleAutoFrame = useCallback(
    async (blob) => {
      try {
        const res = await api.recognizeFace(blob);
        setBbox(res.bbox || null);

        if (res.matched && res.person) {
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
          setVerifiedPerson(res.person);
          setSimilarity(res.similarity ?? null);

          if (activePersonIdRef.current !== pid) {
            activePersonIdRef.current = pid;
            await fetchAndSetContext(pid);
          }
          return;
        }

        clearVerifiedContext();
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
        clearVerifiedContext();
        setBbox(null);
        setCameraState('error');
        setStatusDetail(err.message || 'Network error during recognition');
      }
    },
    [clearVerifiedContext, fetchAndSetContext]
  );

  const handlePhotoUpload = useCallback(
    async (blob) => {
      setManualPersonId('');
      setBbox(null);
      setCameraState('verifying');
      setStatusDetail('Analyzing uploaded photo...');
      try {
        const res = await api.recognizeFace(blob);
        if (res.matched && res.person) {
          activePersonIdRef.current = res.person.id;
          setVerifiedPerson(res.person);
          setSimilarity(res.similarity ?? null);
          setCameraState('verified');
          setStatusDetail(`Matched · ${res.person.full_name}`);
          await fetchAndSetContext(res.person.id);
        } else {
          clearVerifiedContext();
          setCameraState(res.status === 'ambiguous' ? 'ambiguous' : 'unknown');
          setStatusDetail(res.reason);
        }
      } catch (err) {
        clearVerifiedContext();
        setCameraState('error');
        setStatusDetail(err.message || 'Photo analysis failed');
      }
    },
    [clearVerifiedContext, fetchAndSetContext]
  );

  const handleManualSelect = async (e) => {
    const pid = e.target.value;
    setManualPersonId(pid);
    if (!pid) {
      clearVerifiedContext();
      setCameraState('inactive');
      setStatusDetail('');
      return;
    }
    const person = persons.find((p) => p.id === pid) || null;
    if (!person) return;
    activePersonIdRef.current = pid;
    setVerifiedPerson(person);
    setSimilarity(null);
    setCameraState('verified');
    setStatusDetail(`Manual · ${person.full_name}`);
    await fetchAndSetContext(pid);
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
          bbox={bbox}
          markerLabel={
            verifiedPerson ? verifiedPerson.full_name : cameraState === 'detecting' ? 'Face detected' : ''
          }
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

              {verifiedPerson && (
                <MemoryCard
                  person={verifiedPerson}
                  contextData={contextData}
                  similarity={similarity}
                  loading={loadingContext}
                  expanded={expanded}
                  setExpanded={setExpanded}
                />
              )}

              {!cameraActive && !verifiedPerson && (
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
