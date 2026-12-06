import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ActivityView({ account, persons, onRestored }) {
  const isPrimaryOwner = account?.id === 'acc_default_owner';
  const [section, setSection] = useState('sources'); // sources | commitments | sessions | artifacts | backups
  const [sources, setSources] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [artifacts, setArtifacts] = useState([]);
  const [backups, setBackups] = useState([]);
  const [approvedMemories, setApprovedMemories] = useState([]);
  const [personFilter, setPersonFilter] = useState('');
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [openedSession, setOpenedSession] = useState(null);
  const [confirmRestore, setConfirmRestore] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [srcs, sess, arts, mems] = await Promise.all([
        api.listSources(),
        api.listSessions(),
        api.listArtifacts(),
        api.listMemories(undefined, 'approved'),
      ]);
      setSources(srcs);
      setSessions(sess);
      setArtifacts(arts);
      setApprovedMemories(mems);
      if (isPrimaryOwner) {
        try {
          setBackups(await api.listBackups());
        } catch {
          setBackups([]);
        }
      } else {
        setBackups([]);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load activity archive.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, isPrimaryOwner]);

  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResults(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.searchWorkspace(q, personFilter || undefined);
        setSearchResults(res);
      } catch {
        // ignore transient search errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [search, personFilter]);

  const handleToggleComplete = async (mem) => {
    setBusy(true);
    try {
      await api.completeMemory(mem.id, !mem.completed);
      await loadAll();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update commitment status.');
    } finally {
      setBusy(false);
    }
  };

  const personMap = Object.fromEntries(persons.map((p) => [p.id, p.full_name]));

  const filteredSources = sources.filter((s) => {
    if (personFilter && s.person_id !== personFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const pName = (personMap[s.person_id] || '').toLowerCase();
      if (
        !s.title.toLowerCase().includes(q) &&
        !s.raw_content.toLowerCase().includes(q) &&
        !pName.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const filteredSessions = sessions.filter((ses) => {
    if (personFilter && ses.person_id !== personFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const pName = (personMap[ses.person_id] || '').toLowerCase();
      if (!ses.final_transcript.toLowerCase().includes(q) && !pName.includes(q)) return false;
    }
    return true;
  });

  const filteredArtifacts = artifacts.filter((art) => {
    if (personFilter && art.person_id !== personFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const pName = (personMap[art.person_id] || '').toLowerCase();
      if (!art.original_filename.toLowerCase().includes(q) && !pName.includes(q)) return false;
    }
    return true;
  });

  const handleOpenSession = async (sessionId) => {
    setErrorMsg('');
    try {
      const detail = await api.getSession(sessionId);
      setOpenedSession(detail);
    } catch (err) {
      setErrorMsg(err.message || 'Could not reopen transcript.');
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const created = await api.createBackup();
      setStatusMsg(`Created backup ${created.filename} (${formatBytes(created.size_bytes)}).`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err.message || 'Backup creation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!confirmRestore) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.restoreBackup(confirmRestore);
      setStatusMsg(res.message);
      setConfirmRestore(null);
      await loadAll();
      if (onRestored) await onRestored();
    } catch (err) {
      setErrorMsg(err.message || 'Backup restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="content-page activity-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Approved memory archive</span>
          <h1>A history you can trace.</h1>
          <p>
            Inspect preserved sources, reopen transcription sessions, download stored artifacts,
            and manage consistent SQLite + file backups.
          </p>
        </div>
        {isPrimaryOwner && (
          <button
            type="button"
            className="primary-button"
            disabled={busy}
            onClick={handleCreateBackup}
          >
            <FigmaIcon name="shield" size={14} />
            {busy ? 'Working...' : 'Create backup'}
          </button>
        )}
      </div>

      {statusMsg && (
        <p style={{ color: '#73ddb0', fontSize: '11px', marginBottom: '14px' }}>{statusMsg}</p>
      )}
      {errorMsg && (
        <p style={{ color: '#ff7d88', fontSize: '11px', marginBottom: '14px' }}>{errorMsg}</p>
      )}

      <div className="review-toolbar" style={{ marginBottom: '18px' }}>
        <div className="review-tabs">
          <button
            type="button"
            className={section === 'sources' ? 'active' : ''}
            onClick={() => setSection('sources')}
          >
            Sources <span>{sources.length}</span>
          </button>
          <button
            type="button"
            className={section === 'commitments' ? 'active' : ''}
            onClick={() => setSection('commitments')}
          >
            Commitments{' '}
            <span>
              {approvedMemories.filter((m) => (m.category === 'commitment' || m.category === 'followup') && !m.completed).length}
            </span>
          </button>
          <button
            type="button"
            className={section === 'sessions' ? 'active' : ''}
            onClick={() => setSection('sessions')}
          >
            Sessions <span>{sessions.length}</span>
          </button>
          <button
            type="button"
            className={section === 'artifacts' ? 'active' : ''}
            onClick={() => setSection('artifacts')}
          >
            Artifacts <span>{artifacts.length}</span>
          </button>
          {isPrimaryOwner && (
            <button
              type="button"
              className={section === 'backups' ? 'active' : ''}
              onClick={() => setSection('backups')}
            >
              Backups <span>{backups.length}</span>
            </button>
          )}
        </div>

        <div className="search-field small">
          <FigmaIcon name="search" size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search archive..."
          />
        </div>
      </div>

      {section !== 'backups' && (
        <div className="filter-row">
          <button
            type="button"
            className={personFilter === '' ? 'active' : ''}
            onClick={() => setPersonFilter('')}
          >
            All activity
          </button>
          {persons.map((p) => (
            <button
              type="button"
              key={p.id}
              className={personFilter === p.id ? 'active' : ''}
              onClick={() => setPersonFilter(p.id)}
            >
              {p.full_name}
            </button>
          ))}
        </div>
      )}

      {searchResults && (
        <div
          style={{
            marginBottom: '22px',
            padding: '16px',
            border: '1px solid rgba(117,217,255,.25)',
            borderRadius: '8px',
            background: 'rgba(13,23,40,.7)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
            <span className="eyebrow">
              Search results for “{searchResults.query}” · {searchResults.memories.length} memor
              {searchResults.memories.length === 1 ? 'y' : 'ies'} · {searchResults.sources.length}{' '}
              source(s) · {searchResults.sessions.length} session(s)
            </span>
          </div>
          {searchResults.memories.map((m) => (
            <div key={m.id} style={{ padding: '7px 0', borderTop: '1px solid var(--line)', fontSize: '11px' }}>
              <span className="eyebrow" style={{ fontSize: '8px', color: 'var(--cyan)' }}>
                {personMap[m.person_id] || m.person_id} · {m.category.replace('_', ' ')} · {m.memory_date}
              </span>
              <p style={{ margin: '4px 0 0', color: 'var(--white)' }}>{m.content}</p>
            </div>
          ))}
        </div>
      )}

      {section === 'commitments' && (() => {
        const items = approvedMemories.filter(
          (m) =>
            (m.category === 'commitment' || m.category === 'followup') &&
            (!personFilter || m.person_id === personFilter)
        );
        return items.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px' }}>
            No approved commitments or follow-up actions yet.
          </p>
        ) : (
          <div className="people-list">
            <div className="list-head">
              <span>Commitment &amp; Person</span>
              <span>Status</span>
              <span>Due / Source</span>
              <span />
            </div>
            {items.map((c) => (
              <article className="person-row" key={c.id}>
                <div className="person-cell">
                  <div className={`list-avatar ${c.completed ? 'cyan' : 'violet'}`}>
                    {c.completed ? 'OK' : 'ACT'}
                  </div>
                  <div>
                    <strong style={{ textDecoration: c.completed ? 'line-through' : 'none', opacity: c.completed ? 0.65 : 1 }}>
                      {c.content}
                    </strong>
                    <small>
                      {personMap[c.person_id] || c.person_id} · {c.category.replace('_', ' ')}
                    </small>
                  </div>
                </div>
                <span className={`consent ${c.completed ? '' : 'due'}`}>
                  <i />
                  {c.completed ? 'Completed' : 'Open'}
                </span>
                <time>
                  {c.due_date ? `Due: ${c.due_date} · ` : ''}
                  {c.source_title || c.memory_date}
                </time>
                <div className="person-actions">
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary-button"
                    style={{ padding: '6px 10px', fontSize: '9px' }}
                    onClick={() => handleToggleComplete(c)}
                  >
                    {c.completed ? 'Reopen' : 'Mark complete'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        );
      })()}

      {section === 'sources' && (
        filteredSources.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px' }}>
            No recorded sources match your current filter.
          </p>
        ) : (
          <div className="history-layout">
            <div className="month-label">
              <span>Sources</span>
              <b>{filteredSources.length} item(s)</b>
            </div>
            <div className="timeline">
              {filteredSources.map((src) => {
                const linked = approvedMemories.filter((m) => m.source_id === src.id);
                const dateParts = (src.interaction_date || '').split('-');
                const day = dateParts[2] || '—';
                const ym =
                  dateParts.length >= 2 ? `${dateParts[0]}-${dateParts[1]}` : src.interaction_date;
                return (
                  <article className="timeline-simple" key={src.id}>
                    <div className="timeline-date">
                      <b>{day}</b>
                      <span>
                        {ym}
                        <br />
                        {src.source_type.replace('_', ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="eyebrow">
                        {personMap[src.person_id] || src.person_id} · {linked.length} approved ·{' '}
                        {src.processing_status}
                      </span>
                      <h3>{src.title}</h3>
                      <p>
                        {src.raw_content.length > 220
                          ? `${src.raw_content.slice(0, 220)}…`
                          : src.raw_content}
                      </p>
                    </div>
                    {src.artifact_id && (
                      <a
                        className="secondary-button"
                        href={api.artifactContentUrl(src.artifact_id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <FigmaIcon name="arrow" size={13} />
                        Original file
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )
      )}

      {section === 'sessions' && (
        filteredSessions.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px' }}>
            No saved transcription sessions yet.
          </p>
        ) : (
          <div className="people-list">
            <div className="list-head">
              <span>Session &amp; Person</span>
              <span>Provider</span>
              <span>Started</span>
              <span />
            </div>
            {filteredSessions.map((ses) => (
              <article className="person-row" key={ses.id}>
                <div className="person-cell">
                  <div className="list-avatar cyan">ST</div>
                  <div>
                    <strong>{personMap[ses.person_id] || ses.person_id}</strong>
                    <small>{ses.id}</small>
                  </div>
                </div>
                <span className="consent">
                  <i />
                  {ses.provider_info || 'speech'}
                </span>
                <time>{ses.started_at.slice(0, 16).replace('T', ' ')}</time>
                <div className="person-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ padding: '7px 11px', fontSize: '10px' }}
                    onClick={() => handleOpenSession(ses.id)}
                  >
                    Reopen
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {section === 'artifacts' && (
        filteredArtifacts.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px' }}>No stored artifacts yet.</p>
        ) : (
          <div className="people-list">
            <div className="list-head">
              <span>Filename &amp; Owner</span>
              <span>Status</span>
              <span>Size &amp; Date</span>
              <span />
            </div>
            {filteredArtifacts.map((art) => (
              <article className="person-row" key={art.id}>
                <div className="person-cell">
                  <div className="list-avatar">{art.extension.replace('.', '').toUpperCase()}</div>
                  <div>
                    <strong>{art.original_filename}</strong>
                    <small>
                      {personMap[art.person_id] || art.person_id || 'System'} · {art.category} ·{' '}
                      {art.mime_type}
                    </small>
                  </div>
                </div>
                <span className="consent">
                  <i />
                  {art.processing_status}
                </span>
                <time>
                  {formatBytes(art.file_size)} · {art.created_at.slice(0, 10)}
                </time>
                <div className="person-actions">
                  <a
                    className="secondary-button"
                    style={{ padding: '7px 11px', fontSize: '10px' }}
                    href={api.artifactContentUrl(art.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Download
                  </a>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {section === 'backups' && (
        backups.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '12px' }}>
            No backups created yet. Click “Create backup” above to snapshot SQLite and storage.
          </p>
        ) : (
          <div className="people-list">
            <div className="list-head">
              <span>Backup Archive</span>
              <span>Size</span>
              <span>Created</span>
              <span />
            </div>
            {backups.map((b) => (
              <article className="person-row" key={b.filename}>
                <div className="person-cell">
                  <div className="list-avatar violet">ZIP</div>
                  <div>
                    <strong>{b.filename}</strong>
                    <small>SQLite + persistent storage snapshot</small>
                  </div>
                </div>
                <span className="consent">{formatBytes(b.size_bytes)}</span>
                <time>{b.created_at.slice(0, 19).replace('T', ' ')}</time>
                <div className="person-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    style={{ padding: '7px 11px', fontSize: '10px' }}
                    onClick={() => setConfirmRestore(b.filename)}
                  >
                    Restore
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* Reopen Session Transcript Modal */}
      {openedSession && (
        <div className="modal-backdrop" onMouseDown={() => setOpenedSession(null)}>
          <div className="enrollment-modal" onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setOpenedSession(null)}
              aria-label="Close"
            >
              <FigmaIcon name="close" size={18} />
            </button>
            <span className="eyebrow">
              {openedSession.id} · {personMap[openedSession.person_id] || openedSession.person_id}
            </span>
            <h2>Saved session transcript</h2>
            <p style={{ color: 'var(--muted)', fontSize: '10px', marginBottom: '14px' }}>
              Started: {openedSession.started_at} · Ended: {openedSession.ended_at || '—'} ·{' '}
              Provider: {openedSession.provider_info}
            </p>
            <div
              style={{
                border: '1px solid var(--line)',
                borderRadius: '8px',
                background: '#0a111c',
                padding: '14px',
                maxHeight: '280px',
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                fontSize: '12px',
                lineHeight: 1.65,
                color: 'var(--white)',
              }}
            >
              {openedSession.final_transcript}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setOpenedSession(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Restore Confirmation Modal */}
      {confirmRestore && (
        <div className="modal-backdrop" onMouseDown={() => setConfirmRestore(null)}>
          <div className="enrollment-modal" onMouseDown={(e) => e.stopPropagation()}>
            <span className="eyebrow">Confirm restore</span>
            <h2>Restore from backup?</h2>
            <p style={{ color: 'var(--muted)', fontSize: '12px', lineHeight: 1.6 }}>
              Restoring <b>{confirmRestore}</b> will replace the current SQLite database and stored
              files with the snapshot contents. This action cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => setConfirmRestore(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={handleConfirmRestore}
              >
                {busy ? 'Restoring...' : 'Confirm restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
