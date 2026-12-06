import { useCallback, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from './api/client';
import { FigmaIcon } from './components/FigmaIcon';
import RecognizeView from './components/RecognizeView';
import PeopleView from './components/PeopleView';
import IngestView from './components/IngestView';
import ReviewView from './components/ReviewView';
import ActivityView from './components/ActivityView';

function OwnerUnlock({ onUnlocked }) {
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.login(passcode);
      setPasscode('');
      onUnlocked();
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-shell" style={{ display: 'grid', placeItems: 'center', padding: '24px' }}>
      <div className="ambient-light" />
      <form
        onSubmit={handleSubmit}
        className="enrollment-modal"
        style={{ maxWidth: '420px', width: '100%', zIndex: 5 }}
      >
        <div className="logo" style={{ marginBottom: '22px' }}>
          <span className="logo-mark">
            <span />
          </span>
          <span>REMORA</span>
          <small>AI</small>
        </div>

        <span className="eyebrow">Single-owner workspace</span>
        <h2 style={{ font: '400 30px var(--serif)', margin: '10px 0 8px' }}>
          Unlock private memory.
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: '11px', lineHeight: 1.6, margin: '0 0 20px' }}>
          Enter your owner passcode to access enrolled profiles, live recognition, transcripts, and
          stored artifacts.
        </p>

        <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
          <label>
            Owner passcode
            <input
              type="password"
              autoFocus
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter owner passcode"
            />
          </label>
        </div>

        {error && (
          <p style={{ color: '#ff7d88', fontSize: '11px', margin: '12px 0 0' }}>{error}</p>
        )}

        <div className="modal-actions" style={{ marginTop: '20px' }}>
          <button type="submit" className="primary-button" disabled={busy} style={{ width: '100%' }}>
            <FigmaIcon name="shield" size={15} />
            {busy ? 'Verifying...' : 'Unlock workspace'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [view, setView] = useState('camera');
  const [persons, setPersons] = useState([]);
  const [health, setHealth] = useState(null);

  const handleLock = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout network errors
    }
    setAuthenticated(false);
    setPersons([]);
  }, []);

  const [loadError, setLoadError] = useState('');

  const refreshData = useCallback(async () => {
    setLoadError('');
    const [pRes, hRes] = await Promise.allSettled([api.listPersons(), api.health()]);
    if (pRes.status === 'fulfilled') {
      setPersons(pRes.value);
    } else if (pRes.reason?.status !== 401) {
      setLoadError(pRes.reason?.message || 'Failed to load profiles.');
    }
    if (hRes.status === 'fulfilled') {
      setHealth(hRes.value);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthenticated(false);
      setPersons([]);
    });

    api
      .authStatus()
      .then((res) => {
        setAuthenticated(Boolean(res?.authenticated));
      })
      .catch(() => {
        setAuthenticated(false);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  useEffect(() => {
    if (authenticated) {
      refreshData();
    }
  }, [authenticated, refreshData]);

  if (!authChecked) {
    return (
      <div className="app-shell" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="ambient-light" />
        <span className="eyebrow">Checking session...</span>
      </div>
    );
  }

  if (!authenticated) {
    return <OwnerUnlock onUnlocked={() => setAuthenticated(true)} />;
  }

  const totalPending = persons.reduce((acc, p) => acc + (p.pending_memory_count || 0), 0);

  const items = [
    { key: 'camera', label: 'Live', icon: 'camera' },
    { key: 'people', label: 'People', icon: 'users' },
    { key: 'ingest', label: 'Ingest', icon: 'ingest' },
    { key: 'memories', label: 'Memories', icon: 'memory', badge: totalPending },
    { key: 'activity', label: 'Activity', icon: 'activity' },
  ];

  return (
    <div className="app-shell">
      <div className="ambient-light" />

      <header className="topbar">
        <div className="logo" aria-label="Remora AI">
          <span className="logo-mark">
            <span />
          </span>
          <span>REMORA</span>
          <small>AI</small>
        </div>

        <nav className="desktop-nav" aria-label="Primary">
          {items.map((item) => (
            <button
              type="button"
              key={item.key}
              className={view === item.key ? 'active' : ''}
              onClick={() => setView(item.key)}
            >
              {item.label}
              {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="top-actions">
          <button
            type="button"
            className="profile-button"
            onClick={() => setView('people')}
            aria-label="Open identity directory"
          >
            <span>{health?.face_models_ready ? 'ON' : '..'}</span>
            <div>
              <b>
                {persons.length} Profile{persons.length === 1 ? '' : 's'}
              </b>
              <small>{health?.face_models_ready ? 'YuNet + SFace ready' : 'Checking vision'}</small>
            </div>
            <FigmaIcon name="chevron" size={14} />
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={handleLock}
            title="Lock workspace"
            style={{ padding: '7px 11px', fontSize: '10px' }}
          >
            <FigmaIcon name="shield" size={13} />
            Lock
          </button>
        </div>
      </header>

      <nav className="mobile-nav" aria-label="Mobile primary">
        {items.map((item) => (
          <button
            type="button"
            key={item.key}
            className={view === item.key ? 'active' : ''}
            onClick={() => setView(item.key)}
          >
            <FigmaIcon name={item.icon} size={17} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="page-stage" key={view}>
        {view === 'camera' && (
          <RecognizeView
            persons={persons}
            onNavigateReview={() => setView('memories')}
            onSavedSource={refreshData}
          />
        )}
        {view === 'people' && (
          <PeopleView
            persons={persons}
            loadError={loadError}
            onRefresh={refreshData}
            onOpenLive={() => setView('camera')}
          />
        )}
        {view === 'ingest' && (
          <IngestView
            persons={persons}
            onIngested={refreshData}
            onOpenReview={() => setView('memories')}
          />
        )}
        {view === 'memories' && <ReviewView persons={persons} onReviewed={refreshData} />}
        {view === 'activity' && <ActivityView persons={persons} onRestored={refreshData} />}
      </div>
    </div>
  );
}
