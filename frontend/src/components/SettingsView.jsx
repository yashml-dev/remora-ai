import { FigmaIcon } from './FigmaIcon';

export default function SettingsView({ account, health, persons, onLogout, onNavigate }) {
  const consentedCount = persons.filter((p) => p.consent_given).length;

  return (
    <main className="content-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Workspace settings</span>
          <h1>Account &amp; privacy controls.</h1>
          <p>
            Manage your authenticated session, review consent coverage, and inspect privacy
            protections.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
        <div className="panel-card">
          <span className="eyebrow">Account details</span>
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '8px 0 12px' }}>
            {account?.full_name || 'Authenticated Account'}
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 14px' }}>
            Email: <strong style={{ color: 'var(--white)' }}>{account?.email || '—'}</strong>
            <br />
            Account ID: <code>{account?.id || '—'}</code>
          </p>
          <button type="button" className="secondary-button" onClick={onLogout}>
            <FigmaIcon name="shield" size={14} />
            Sign out &amp; invalidate session
          </button>
        </div>

        <div className="panel-card">
          <span className="eyebrow">Privacy &amp; consent</span>
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '8px 0 12px' }}>
            Biometric &amp; memory safeguards
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.65, margin: '0 0 14px' }}>
            Consented profiles: <strong style={{ color: 'var(--cyan)' }}>{consentedCount}</strong> of{' '}
            {persons.length}.<br />
            Raw webcam video and raw microphone audio are never persisted. Extracted memories remain
            pending until approved.
          </p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => onNavigate('people')}
          >
            Manage Consent in People
          </button>
        </div>

        <div className="panel-card">
          <span className="eyebrow">Backend status</span>
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '8px 0 12px' }}>
            Engine configuration
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.65, margin: 0 }}>
            Status: <strong style={{ color: 'var(--cyan)' }}>{health?.status || 'unknown'}</strong>
            <br />
            AI Provider: <code>{health?.ai_provider || 'local'}</code>
            <br />
            YuNet + SFace Models:{' '}
            <code>{health?.face_models_ready ? 'Ready' : 'Not detected'}</code>
          </p>
        </div>
      </div>
    </main>
  );
}
