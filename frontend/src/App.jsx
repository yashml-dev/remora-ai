import { useEffect, useState } from 'react';
import { api } from './api/client';
import { FigmaIcon } from './components/FigmaIcon';
import RecognizeView from './components/RecognizeView';
import PeopleView from './components/PeopleView';
import IngestView from './components/IngestView';
import ReviewView from './components/ReviewView';
import ActivityView from './components/ActivityView';

export default function App() {
  const [view, setView] = useState('camera');
  const [persons, setPersons] = useState([]);
  const [health, setHealth] = useState(null);

  const refreshData = async () => {
    try {
      const [pList, h] = await Promise.all([api.listPersons(), api.health()]);
      setPersons(pList);
      setHealth(h);
    } catch {
      // backend may still be starting
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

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
              <b>{persons.length} Profile{persons.length === 1 ? '' : 's'}</b>
              <small>{health?.face_models_ready ? 'YuNet + SFace ready' : 'Checking vision'}</small>
            </div>
            <FigmaIcon name="chevron" size={14} />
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
        {view === 'activity' && <ActivityView persons={persons} />}
      </div>
    </div>
  );
}
