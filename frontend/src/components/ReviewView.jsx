import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';

const CATEGORIES = [
  { key: 'all', label: 'All memories' },
  { key: 'personal_fact', label: 'Personal facts' },
  { key: 'professional_info', label: 'Professional' },
  { key: 'skill', label: 'Skills & expertise' },
  { key: 'preference', label: 'Preferences' },
  { key: 'fact', label: 'General facts' },
  { key: 'discussion', label: 'Discussions' },
  { key: 'decision', label: 'Decisions' },
  { key: 'commitment', label: 'Commitments' },
  { key: 'followup', label: 'Follow-up actions' },
];

export default function ReviewView({ persons, onReviewed }) {
  const [statusTab, setStatusTab] = useState('all'); // all | pending | approved | rejected
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [memories, setMemories] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState(false);

  const loadMemories = async () => {
    const data = await api.listMemories();
    setMemories(data);
  };

  useEffect(() => {
    loadMemories();
  }, []);

  const personMap = Object.fromEntries(persons.map((p) => [p.id, p.full_name]));
  const pendingCount = memories.filter((m) => m.status === 'pending').length;

  const filtered = memories.filter((m) => {
    if (statusTab !== 'all' && m.status !== statusTab) return false;
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const pName = (personMap[m.person_id] || '').toLowerCase();
      const sTitle = (m.source_title || '').toLowerCase();
      if (
        !m.content.toLowerCase().includes(q) &&
        !pName.includes(q) &&
        !sTitle.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const handleDecision = async (mem, decision) => {
    setBusy(true);
    try {
      await api.reviewMemory(mem.id, {
        status: decision,
        content: editingId === mem.id ? editText : undefined,
      });
      setEditingId(null);
      await loadMemories();
      if (onReviewed) await onReviewed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="content-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Memory review</span>
          <h1>Trust is reviewed, not assumed.</h1>
          <p>Approve only the information that deserves to become permanent context.</p>
        </div>
        <div className="review-count">
          <b>{String(pendingCount).padStart(2, '0')}</b>
          <span>
            Pending
            <br />
            review
          </span>
        </div>
      </div>

      <div className="review-toolbar">
        <div className="review-tabs">
          <button
            type="button"
            className={statusTab === 'all' ? 'active' : ''}
            onClick={() => setStatusTab('all')}
          >
            All suggestions
          </button>
          <button
            type="button"
            className={statusTab === 'pending' ? 'active' : ''}
            onClick={() => setStatusTab('pending')}
          >
            Pending <span>{pendingCount}</span>
          </button>
          <button
            type="button"
            className={statusTab === 'approved' ? 'active' : ''}
            onClick={() => setStatusTab('approved')}
          >
            Approved
          </button>
          <button
            type="button"
            className={statusTab === 'rejected' ? 'active' : ''}
            onClick={() => setStatusTab('rejected')}
          >
            Rejected
          </button>
        </div>

        <div className="search-field small">
          <FigmaIcon name="search" size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories"
          />
        </div>
      </div>

      <div className="review-layout">
        <aside className="category-rail">
          <span>Filter by category</span>
          {CATEGORIES.map((c) => {
            const count =
              c.key === 'all'
                ? memories.length
                : memories.filter((m) => m.category === c.key).length;
            return (
              <button
                type="button"
                key={c.key}
                className={categoryFilter === c.key ? 'active' : ''}
                onClick={() => setCategoryFilter(c.key)}
              >
                {c.label}
                <b>{String(count).padStart(2, '0')}</b>
              </button>
            );
          })}
        </aside>

        <div className="memory-review-list">
          {filtered.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '12px', padding: '28px 0' }}>
              No memories match this filter.
            </p>
          ) : (
            filtered.map((memory, i) => (
              <article className={`review-item status-${memory.status}`} key={memory.id}>
                <div className="review-number">{String(i + 1).padStart(2, '0')}</div>
                <div className="review-main">
                  <div className="review-meta">
                    <span>{personMap[memory.person_id] || memory.person_id}</span>
                    <i />
                    <span>{memory.category}</span>
                    <i />
                    <time>{memory.memory_date}</time>
                  </div>

                  {editingId === memory.id ? (
                    <textarea
                      rows={2}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      style={{
                        width: '100%',
                        marginTop: '10px',
                        marginBottom: '10px',
                        background: '#0a111c',
                        border: '1px solid var(--cyan)',
                        borderRadius: '6px',
                        padding: '10px',
                        color: 'white',
                        fontSize: '13px',
                      }}
                    />
                  ) : (
                    <blockquote>“{memory.content}”</blockquote>
                  )}

                  <p>
                    Source <b>{memory.source_title || memory.source_id}</b>
                  </p>
                </div>

                <div className="review-status">
                  {memory.status === 'pending' || editingId === memory.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        className="approve"
                        onClick={() => handleDecision(memory, 'approved')}
                      >
                        <FigmaIcon name="check" size={14} />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDecision(memory, 'rejected')}
                      >
                        <FigmaIcon name="close" size={14} />
                        Reject
                      </button>
                      {editingId !== memory.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(memory.id);
                            setEditText(memory.content);
                          }}
                        >
                          <span>Edit</span>
                        </button>
                      ) : (
                        <button type="button" onClick={() => setEditingId(null)}>
                          <span>Cancel</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span className={`final-status ${memory.status}`}>
                      <FigmaIcon name={memory.status === 'approved' ? 'check' : 'close'} size={13} />
                      {memory.status}
                    </span>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
