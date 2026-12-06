import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';

export default function ActivityView({ persons }) {
  const [sources, setSources] = useState([]);
  const [approvedMemories, setApprovedMemories] = useState([]);
  const [personFilter, setPersonFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([api.listSources(), api.listMemories(undefined, 'approved')])
      .then(([srcs, mems]) => {
        setSources(srcs);
        setApprovedMemories(mems);
      })
      .catch(() => {});
  }, []);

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

  return (
    <main className="content-page activity-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Approved memory archive</span>
          <h1>A history you can trace.</h1>
          <p>
            Search preserved sources, interaction dates, and approved memories across every
            consented profile.
          </p>
        </div>
      </div>

      <div className="history-search">
        <FigmaIcon name="search" size={20} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search approved memories, people, or interactions…"
        />
      </div>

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

      {filteredSources.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '12px' }}>
          No recorded interactions match your current filter yet.
        </p>
      ) : (
        <div className="history-layout">
          <div className="month-label">
            <span>Archive</span>
            <b>{filteredSources.length} source(s)</b>
          </div>

          <div className="timeline">
            {filteredSources.map((src) => {
              const linked = approvedMemories.filter((m) => m.source_id === src.id);
              const dateParts = (src.interaction_date || '').split('-');
              const day = dateParts[2] || '—';
              const ym = dateParts.length >= 2 ? `${dateParts[0]}-${dateParts[1]}` : src.interaction_date;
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
                      {personMap[src.person_id] || src.person_id} · {linked.length} approved
                    </span>
                    <h3>{src.title}</h3>
                    <p>
                      {src.raw_content.length > 220
                        ? `${src.raw_content.slice(0, 220)}…`
                        : src.raw_content}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
