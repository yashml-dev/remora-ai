import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';

export default function OverviewView({ account, persons, onNavigate }) {
  const [memories, setMemories] = useState([]);
  const [sources, setSources] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([api.listMemories(), api.listSources(), api.listSessions()])
      .then(([mems, srcs, sess]) => {
        setMemories(mems);
        setSources(srcs);
        setSessions(sess);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load workspace overview.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const personMap = Object.fromEntries(persons.map((p) => [p.id, p.full_name]));
  const pending = memories.filter((m) => m.status === 'pending');
  const approved = memories.filter((m) => m.status === 'approved');

  return (
    <main className="content-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Command centre</span>
          <h1>Welcome back, {account?.full_name || 'Owner'}.</h1>
          <p>
            Review pending memories, manage enrolled people, ingest documents, or launch live
            identity recognition.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="primary-button"
            onClick={() => onNavigate('identity')}
          >
            <FigmaIcon name="camera" size={14} />
            Identity Recognition
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => onNavigate('documents')}
          >
            <FigmaIcon name="upload" size={14} />
            Upload Document
          </button>
        </div>
      </div>

      {error && (
        <p style={{ color: '#ff7d88', fontSize: '12px', marginBottom: '16px' }}>{error}</p>
      )}

      {/* Operational Metrics from real APIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          marginBottom: '26px',
        }}
      >
        <div className="panel-card">
          <span className="eyebrow">People</span>
          <div style={{ fontSize: '30px', fontWeight: 800, marginTop: '6px' }}>{persons.length}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>Enrolled profiles</small>
        </div>
        <div className="panel-card">
          <span className="eyebrow">Pending Review</span>
          <div style={{ fontSize: '30px', fontWeight: 800, color: 'var(--cyan)', marginTop: '6px' }}>
            {loading ? '—' : pending.length}
          </div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>Awaiting approval</small>
        </div>
        <div className="panel-card">
          <span className="eyebrow">Approved Context</span>
          <div style={{ fontSize: '30px', fontWeight: 800, marginTop: '6px' }}>
            {loading ? '—' : approved.length}
          </div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>Retrievable memories</small>
        </div>
        <div className="panel-card">
          <span className="eyebrow">Sources &amp; Sessions</span>
          <div style={{ fontSize: '30px', fontWeight: 800, marginTop: '6px' }}>
            {loading ? '—' : sources.length + sessions.length}
          </div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>
            {sources.length} source(s) · {sessions.length} session(s)
          </small>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
        {/* Pending Memory Reviews */}
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <span className="eyebrow">Review queue</span>
              <h3 style={{ margin: '4px 0 0', fontSize: '18px', fontWeight: 700 }}>Pending memories</h3>
            </div>
            <button
              type="button"
              className="secondary-button"
              style={{ padding: '6px 11px', fontSize: '11px' }}
              onClick={() => onNavigate('memories')}
            >
              Open Library
            </button>
          </div>
          {pending.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '12px', margin: 0 }}>
              No memories waiting for review.
            </p>
          ) : (
            pending.slice(0, 4).map((m) => (
              <div key={m.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                <div style={{ fontSize: '10px', color: 'var(--cyan)', fontFamily: 'var(--mono)' }}>
                  {personMap[m.person_id] || m.person_id} · {m.category}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--white)' }}>
                  {m.content}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Recent Documents & Sessions */}
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <span className="eyebrow">Recent activity</span>
              <h3 style={{ margin: '4px 0 0', fontSize: '18px', fontWeight: 700 }}>Documents &amp; sessions</h3>
            </div>
            <button
              type="button"
              className="secondary-button"
              style={{ padding: '6px 11px', fontSize: '11px' }}
              onClick={() => onNavigate('sessions')}
            >
              View History
            </button>
          </div>
          {sources.length === 0 && sessions.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '12px', margin: 0 }}>
              No documents or transcription sessions recorded yet.
            </p>
          ) : (
            sources.slice(0, 4).map((s) => (
              <div key={s.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                <div style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'var(--mono)' }}>
                  {personMap[s.person_id] || s.person_id} · {s.interaction_date} · {s.source_type}
                </div>
                <div style={{ fontSize: '13px', fontWeight: 600, marginTop: '3px' }}>{s.title}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
