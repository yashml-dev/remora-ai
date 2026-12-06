import { useCallback, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from './api/client';
import { FigmaIcon } from './components/FigmaIcon';
import LandingPage from './components/LandingPage';
import OverviewView from './components/OverviewView';
import RecognizeView from './components/RecognizeView';
import PeopleView from './components/PeopleView';
import IngestView from './components/IngestView';
import ReviewView from './components/ReviewView';
import ActivityView from './components/ActivityView';
import SettingsView from './components/SettingsView';

function AuthGate({ initialMode = 'login', onBackLanding, onUnlocked }) {
  const [mode, setMode] = useState(initialMode); // login | register | forgot | recovery_shown
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [securityCode, setSecurityCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [issuedRecovery, setIssuedRecovery] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setInfoMsg('');
    setSecurityCode('');
    setConfirmCode('');
    setRecoveryCodeInput('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.login(email.trim(), securityCode);
      setSecurityCode('');
      onUnlocked(res.account || null);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.register({
        full_name: fullName.trim(),
        email: email.trim(),
        security_code: securityCode,
        confirm_security_code: confirmCode,
      });
      setSecurityCode('');
      setConfirmCode('');
      setIssuedRecovery({
        account: res.account,
        recovery_code: res.recovery_code,
      });
      setMode('recovery_shown');
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.forgotReset({
        email: email.trim(),
        recovery_code: recoveryCodeInput.trim(),
        new_security_code: securityCode,
        confirm_security_code: confirmCode,
      });
      setSecurityCode('');
      setConfirmCode('');
      setRecoveryCodeInput('');
      setInfoMsg(`Security code updated. Your new one-time recovery code: ${res.recovery_code}`);
      setMode('login');
    } catch (err) {
      setError(err.message || 'Unable to verify recovery credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-shell" style={{ display: 'grid', placeItems: 'center', padding: '24px' }}>
      <div className="ambient-light" />
      <div className="enrollment-modal" style={{ maxWidth: '440px', width: '100%', zIndex: 5 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div className="logo">
            <span className="logo-mark">
              <span />
            </span>
            <span>REMORA</span>
            <small>AI</small>
          </div>
          {onBackLanding && (
            <button
              type="button"
              onClick={onBackLanding}
              style={{ background: 'none', border: 0, color: 'var(--muted)', fontSize: '11px', cursor: 'pointer' }}
            >
              Back
            </button>
          )}
        </div>

        {mode === 'recovery_shown' && issuedRecovery ? (
          <div>
            <span className="eyebrow">Account created</span>
            <h2 style={{ fontSize: '24px', fontWeight: 700, margin: '10px 0 8px' }}>
              Save your recovery code.
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '12px', lineHeight: 1.6 }}>
              This one-time recovery code is shown only once. Store it safely in case you ever
              forget your security code.
            </p>
            <div
              style={{
                margin: '16px 0',
                padding: '12px 14px',
                borderRadius: '8px',
                background: '#08090D',
                border: '1px solid var(--line-cyan)',
                fontFamily: 'var(--mono)',
                fontSize: '13px',
                color: 'var(--cyan)',
                textAlign: 'center',
                userSelect: 'all',
              }}
            >
              {issuedRecovery.recovery_code}
            </div>
            <button
              type="button"
              className="primary-button"
              style={{ width: '100%' }}
              onClick={() => onUnlocked(issuedRecovery.account)}
            >
              Continue to workspace <FigmaIcon name="arrow" size={14} />
            </button>
          </div>
        ) : (
          <form
            onSubmit={
              mode === 'register'
                ? handleRegister
                : mode === 'forgot'
                ? handleForgotReset
                : handleLogin
            }
          >
            <span className="eyebrow">
              {mode === 'register'
                ? 'Create private workspace'
                : mode === 'forgot'
                ? 'Account recovery'
                : 'Private workspace'}
            </span>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '10px 0 8px' }}>
              {mode === 'register'
                ? 'Create an account.'
                : mode === 'forgot'
                ? 'Reset security code.'
                : 'Sign in to Remora.'}
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '12px', lineHeight: 1.6, margin: '0 0 18px' }}>
              {mode === 'register'
                ? 'Each account has an isolated workspace for people, face embeddings, memories, and transcripts.'
                : mode === 'forgot'
                ? 'Enter your account email and one-time recovery code to set a new security code.'
                : 'Enter your email and security code to access your isolated memory workspace.'}
            </p>

            {infoMsg && (
              <p
                style={{
                  color: 'var(--cyan)',
                  fontSize: '11px',
                  marginBottom: '14px',
                  padding: '10px',
                  borderRadius: '8px',
                  background: 'rgba(67,224,213,.08)',
                  border: '1px solid var(--line-cyan)',
                }}
              >
                {infoMsg}
              </p>
            )}

            <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
              {mode === 'register' && (
                <label>
                  Full name *
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                  />
                </label>
              )}

              <label>
                Email address *
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </label>

              {mode === 'forgot' && (
                <label>
                  Recovery code *
                  <input
                    type="text"
                    required
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value)}
                    placeholder="remora-rec-..."
                  />
                </label>
              )}

              <label>
                {mode === 'forgot' ? 'New security code *' : 'Security code *'}
                <input
                  type="password"
                  required
                  value={securityCode}
                  onChange={(e) => setSecurityCode(e.target.value)}
                  placeholder="Min 8 chars, letters & numbers"
                />
              </label>

              {(mode === 'register' || mode === 'forgot') && (
                <label>
                  Confirm security code *
                  <input
                    type="password"
                    required
                    value={confirmCode}
                    onChange={(e) => setConfirmCode(e.target.value)}
                    placeholder="Re-enter security code"
                  />
                </label>
              )}
            </div>

            {error && (
              <p style={{ color: '#ff7d88', fontSize: '11px', margin: '12px 0 0' }}>{error}</p>
            )}

            <div className="modal-actions" style={{ marginTop: '18px' }}>
              <button type="submit" className="primary-button" disabled={busy} style={{ width: '100%' }}>
                <FigmaIcon name="shield" size={15} />
                {busy
                  ? 'Please wait...'
                  : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                  ? 'Reset security code'
                  : 'Sign in'}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: '16px',
                fontSize: '11px',
                color: 'var(--cyan)',
              }}
            >
              {mode === 'login' ? (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
                  >
                    Create account
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0, color: 'var(--muted)' }}
                  >
                    Forgot security code?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
                >
                  Back to sign in
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState(null); // null (landing) | 'login' | 'register'
  const [account, setAccount] = useState(null);
  const [view, setView] = useState('overview');
  const [persons, setPersons] = useState([]);
  const [health, setHealth] = useState(null);
  const [loadError, setLoadError] = useState('');

  const handleLock = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout network errors
    }
    setAuthenticated(false);
    setAccount(null);
    setPersons([]);
    setAuthMode(null);
  }, []);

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
      setAccount(null);
      setPersons([]);
    });

    api
      .authStatus()
      .then((res) => {
        setAuthenticated(Boolean(res?.authenticated));
        setAccount(res?.account || null);
      })
      .catch(() => {
        setAuthenticated(false);
        setAccount(null);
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
    if (!authMode) {
      return <LandingPage onOpenAuth={(m) => setAuthMode(m)} />;
    }
    return (
      <AuthGate
        initialMode={authMode}
        onBackLanding={() => setAuthMode(null)}
        onUnlocked={(acc) => {
          setAccount(acc);
          setAuthenticated(true);
          setAuthMode(null);
        }}
      />
    );
  }

  const totalPending = persons.reduce((acc, p) => acc + (p.pending_memory_count || 0), 0);

  const items = [
    { key: 'overview', label: 'Overview', icon: 'activity' },
    { key: 'people', label: 'People', icon: 'users' },
    { key: 'memories', label: 'Memory Library', icon: 'memory', badge: totalPending },
    { key: 'documents', label: 'Documents', icon: 'ingest' },
    { key: 'sessions', label: 'Sessions', icon: 'mic' },
    { key: 'identity', label: 'Identity Recognition', icon: 'camera' },
    { key: 'settings', label: 'Settings', icon: 'shield' },
  ];

  return (
    <div className="app-shell">
      <div className="ambient-light" />

      <div className="workspace-shell">
        <aside className="sidebar" aria-label="Workspace sidebar">
          <div className="logo" aria-label="Remora AI" style={{ paddingLeft: '6px' }}>
            <span className="logo-mark">
              <span />
            </span>
            <span>REMORA</span>
            <small>AI</small>
          </div>

          <nav className="sidebar-nav">
            {items.map((item) => (
              <button
                type="button"
                key={item.key}
                className={view === item.key ? 'active' : ''}
                onClick={() => setView(item.key)}
              >
                <FigmaIcon name={item.icon} size={16} />
                <span>{item.label}</span>
                {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <div style={{ padding: '4px 6px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600 }}>{account?.full_name || 'Owner'}</div>
              <div style={{ fontSize: '10px', color: 'var(--muted)' }}>{account?.email || ''}</div>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={handleLock}
              style={{ width: '100%', padding: '8px 12px', fontSize: '11px' }}
            >
              <FigmaIcon name="shield" size={13} />
              Sign out
            </button>
          </div>
        </aside>

        <div className="main-column">
          <header className="compact-topbar">
            <span className="eyebrow">
              {items.find((i) => i.key === view)?.label || 'Workspace'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', color: 'var(--muted)' }}>
              <span>{persons.length} profile(s)</span>
              <span>·</span>
              <span style={{ color: health?.face_models_ready ? 'var(--cyan)' : 'var(--muted)' }}>
                {health?.face_models_ready ? 'YuNet + SFace Ready' : 'Vision Offline'}
              </span>
            </div>
          </header>

          {view === 'overview' && (
            <OverviewView account={account} persons={persons} onNavigate={setView} />
          )}
          {view === 'identity' && (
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
              onOpenLive={() => setView('identity')}
            />
          )}
          {view === 'documents' && (
            <IngestView
              persons={persons}
              onIngested={refreshData}
              onOpenReview={() => setView('memories')}
            />
          )}
          {view === 'memories' && <ReviewView persons={persons} onReviewed={refreshData} />}
          {view === 'sessions' && (
            <ActivityView account={account} persons={persons} onRestored={refreshData} />
          )}
          {view === 'settings' && (
            <SettingsView
              account={account}
              health={health}
              persons={persons}
              onLogout={handleLock}
              onNavigate={setView}
            />
          )}
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Mobile primary">
        {items.map((item) => (
          <button
            type="button"
            key={item.key}
            className={view === item.key ? 'active' : ''}
            onClick={() => setView(item.key)}
          >
            <FigmaIcon name={item.icon} size={15} />
            <span>{item.label === 'Memory Library' ? 'Memories' : item.label === 'Identity Recognition' ? 'Identity' : item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
