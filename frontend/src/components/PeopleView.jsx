import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';
import WebcamCapture from './WebcamCapture';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = ['', 'cyan', 'violet'];

export default function PeopleView({ persons, loadError, onRefresh, onOpenLive }) {
  const [search, setSearch] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [step, setStep] = useState(1);
  const [targetPerson, setTargetPerson] = useState(null);
  const [timelineData, setTimelineData] = useState(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  useEffect(() => {
    if (onRefresh) onRefresh();
  }, [onRefresh]);

  const openTimeline = async (person) => {
    setTimelineLoading(true);
    setErrorMsg('');
    try {
      const data = await api.personTimeline(person.id);
      setTimelineData(data);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load person timeline.');
    } finally {
      setTimelineLoading(false);
    }
  };

  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [sampleCount, setSampleCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const filtered = persons.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.full_name.toLowerCase().includes(q) ||
      (p.role || '').toLowerCase().includes(q) ||
      (p.organization || '').toLowerCase().includes(q)
    );
  });

  const openNewEnrollment = () => {
    setTargetPerson(null);
    setFullName('');
    setRole('');
    setOrganization('');
    setConsentChecked(false);
    setSampleCount(0);
    setErrorMsg('');
    setStatusMsg('');
    setStep(1);
    setEnrolling(true);
  };

  const openExistingFaceEnroll = (person) => {
    setTargetPerson(person);
    setFullName(person.full_name);
    setRole(person.role || '');
    setOrganization(person.organization || '');
    setConsentChecked(person.consent_given);
    setSampleCount(person.embedding_count || 0);
    setErrorMsg('');
    setStatusMsg('');
    setStep(person.consent_given ? 3 : 2);
    setEnrolling(true);
  };

  const handleModalContinue = async () => {
    setErrorMsg('');
    if (step === 1) {
      if (!fullName.trim()) {
        setErrorMsg('Full name is required.');
        return;
      }
      setBusy(true);
      try {
        const created = await api.createPerson({
          full_name: fullName.trim(),
          role: role.trim(),
          organization: organization.trim(),
          notes: '',
          consent_given: false,
        });
        setTargetPerson(created);
        await onRefresh();
        setStep(2);
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 2) {
      if (!consentChecked) {
        setErrorMsg('Explicit consent must be confirmed before enrolling a face.');
        return;
      }
      setBusy(true);
      try {
        const updated = await api.updatePerson(targetPerson.id, { consent_given: true });
        setTargetPerson(updated);
        await onRefresh();
        setStep(3);
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step === 3) {
      setStep(4);
      return;
    }

    setEnrolling(false);
  };

  const handleEnrollSample = async (blob, sourceLabel) => {
    if (!targetPerson) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.enrollFace(targetPerson.id, blob, sourceLabel);
      setSampleCount(res.embedding_count);
      setStatusMsg(res.message);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleConsent = async (person) => {
    setBusy(true);
    try {
      await api.updatePerson(person.id, { consent_given: !person.consent_given });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (person) => {
    setBusy(true);
    try {
      await api.deletePerson(person.id);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="content-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Identity directory</span>
          <h1>People, with permission.</h1>
          <p>Manage enrolled profiles, explicit consent, and facial recognition access.</p>
        </div>
        <button type="button" className="primary-button" onClick={openNewEnrollment}>
          <FigmaIcon name="plus" size={15} />
          Add person
        </button>
      </div>

      <div className="privacy-banner">
        <div className="privacy-orbit">
          <FigmaIcon name="shield" size={21} />
        </div>
        <div>
          <strong>Biometric privacy is always visible.</strong>
          <p>
            Face enrollment requires explicit consent. Revoking consent immediately deletes stored
            facial embeddings from SQLite.
          </p>
        </div>
      </div>

      <div className="directory-bar">
        <div className="search-field">
          <FigmaIcon name="search" size={16} />
          <input
            aria-label="Search people"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people or organizations"
          />
        </div>
        <span>
          <b>{String(filtered.length).padStart(2, '0')}</b> enrolled profiles
        </span>
      </div>

      {(loadError || errorMsg) && (
        <p style={{ color: '#ff7d88', fontSize: '11px', marginBottom: '12px' }}>
          {loadError || errorMsg}
        </p>
      )}

      <div className="people-list">
        <div className="list-head">
          <span>Person</span>
          <span>Consent</span>
          <span>Samples, Sources &amp; Memories</span>
          <span />
        </div>

        {filtered.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px', padding: '24px 0' }}>
            {persons.length === 0
              ? 'No profiles registered yet. Click “Add person” to enroll someone.'
              : 'No profiles match your search.'}
          </p>
        ) : (
          filtered.map((person, idx) => (
            <article className="person-row" key={person.id}>
              <div className="person-cell">
                <div className={`list-avatar ${AVATAR_TONES[idx % AVATAR_TONES.length]}`}>
                  {getInitials(person.full_name)}
                </div>
                <div>
                  <strong>{person.full_name}</strong>
                  <small>
                    {[person.role, person.organization].filter(Boolean).join(' · ') || person.id}
                  </small>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleToggleConsent(person)}
                disabled={busy}
                className={`consent ${!person.consent_given ? 'due' : ''}`}
                title="Click to toggle consent"
              >
                <i />
                {person.consent_given ? 'Confirmed' : 'Consent required'}
              </button>

              <time>
                {person.embedding_count} face(s) · {person.source_count} source(s) ·{' '}
                {person.approved_memory_count} approved · {person.pending_memory_count} pending
              </time>

              <div className="person-actions">
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: '6px 9px', fontSize: '9px' }}
                  title="View person timeline"
                  onClick={() => openTimeline(person)}
                >
                  {timelineLoading ? '...' : 'Timeline'}
                </button>
                <button
                  type="button"
                  className="ghost-icon"
                  title="Enroll face sample"
                  onClick={() => openExistingFaceEnroll(person)}
                >
                  <FigmaIcon name="camera" size={15} />
                </button>
                <button
                  type="button"
                  className="ghost-icon"
                  title="Delete profile"
                  onClick={() => handleDelete(person)}
                  disabled={busy}
                >
                  <FigmaIcon name="close" size={14} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="manual-fallback">
        <span>
          <FigmaIcon name="users" size={17} />
        </span>
        <div>
          <strong>Recognition not certain?</strong>
          <p>Manual identity selection is always available in the live workspace.</p>
        </div>
        <button type="button" onClick={onOpenLive}>
          Open selector
        </button>
      </div>

      {enrolling && (
        <div className="modal-backdrop" onMouseDown={() => setEnrolling(false)}>
          <div className="enrollment-modal" onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setEnrolling(false)}
              aria-label="Close modal"
            >
              <FigmaIcon name="close" size={18} />
            </button>
            <span className="eyebrow">
              {targetPerson ? targetPerson.full_name : 'New enrollment'} · Step {step} of 4
            </span>
            <h2>
              {step === 1
                ? 'Who are you adding?'
                : step === 2
                ? 'Confirm clear consent.'
                : step === 3
                ? 'Capture enrollment samples.'
                : 'Profile ready.'}
            </h2>
            <div className="steps">
              {[1, 2, 3, 4].map((n) => (
                <i key={n} className={n <= step ? 'active' : ''} />
              ))}
            </div>

            {errorMsg && (
              <p style={{ color: '#ff7d88', fontSize: '11px', marginBottom: '12px' }}>{errorMsg}</p>
            )}
            {statusMsg && (
              <p style={{ color: '#73ddb0', fontSize: '11px', marginBottom: '12px' }}>{statusMsg}</p>
            )}

            {step === 1 && (
              <div className="form-grid">
                <label>
                  Full name *
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full name"
                  />
                </label>
                <label>
                  Role
                  <input
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Professional role"
                  />
                </label>
                <label className="wide">
                  Organization
                  <input
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Organization"
                  />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="consent-panel">
                <FigmaIcon name="shield" size={27} />
                <h3>Explicit consent required</h3>
                <p>
                  The person must understand how their facial samples and approved memories will be
                  stored in SQLite.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                  />
                  I confirm this person has provided explicit consent.
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="capture-panel">
                <WebcamCapture
                  onCapture={handleEnrollSample}
                  actionLabel={busy ? 'Enrolling...' : 'Enroll sample'}
                  disabled={busy}
                />
                <p style={{ marginTop: '12px' }}>
                  Capture 1–3 clear angles in even lighting ({sampleCount} enrolled).
                </p>
                <div className="sample-dots">
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={sampleCount >= n ? 'done' : ''} />
                  ))}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="success-panel">
                <span>
                  <FigmaIcon name="check" size={28} />
                </span>
                <h3>Enrollment complete</h3>
                <p>
                  {targetPerson?.full_name} now has {sampleCount} face sample(s) and can be
                  recognized after verification.
                </p>
              </div>
            )}

            <div className="modal-actions">
              {step > 1 && step < 4 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setStep(step - 1)}
                >
                  Back
                </button>
              )}
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={handleModalContinue}
              >
                {step === 4 ? 'Done' : step === 3 ? 'Finish' : 'Continue'}
                <FigmaIcon name="arrow" size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {timelineData && (
        <div className="modal-backdrop" onMouseDown={() => setTimelineData(null)}>
          <div
            className="enrollment-modal"
            style={{ width: 'min(720px, 100%)' }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setTimelineData(null)}
              aria-label="Close timeline"
            >
              <FigmaIcon name="close" size={18} />
            </button>
            <span className="eyebrow">Person memory timeline</span>
            <h2>{timelineData.person.full_name}</h2>
            <p style={{ color: 'var(--muted)', fontSize: '11px', marginBottom: '18px' }}>
              {timelineData.sources.length} source(s) · {timelineData.sessions.length} session(s) ·{' '}
              {timelineData.memories.length} approved memory item(s)
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '55svh', overflowY: 'auto' }}>
              <div>
                <span className="eyebrow" style={{ color: 'var(--cyan)' }}>
                  Approved memories
                </span>
                {timelineData.memories.length === 0 ? (
                  <p style={{ color: 'var(--muted)', fontSize: '11px', marginTop: '6px' }}>
                    No approved memories yet.
                  </p>
                ) : (
                  timelineData.memories.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        marginTop: '8px',
                        padding: '10px 12px',
                        border: '1px solid var(--line)',
                        borderRadius: '6px',
                        background: 'rgba(255,255,255,.02)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--cyan)', fontFamily: 'var(--mono)' }}>
                        <span>{m.category.replace('_', ' ').toUpperCase()}</span>
                        <span style={{ color: 'var(--muted)' }}>
                          {m.memory_date} · {m.source_title || m.source_id}
                        </span>
                      </div>
                      <p style={{ margin: '5px 0 0', fontSize: '12px', color: 'var(--white)' }}>
                        {m.content}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div>
                <span className="eyebrow" style={{ color: 'var(--cyan)' }}>
                  Sources &amp; sessions
                </span>
                {timelineData.sources.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      marginTop: '8px',
                      padding: '10px 12px',
                      border: '1px solid var(--line)',
                      borderRadius: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                      <b>{s.title}</b>
                      <span style={{ color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                        {s.interaction_date} · {s.source_type}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setTimelineData(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
