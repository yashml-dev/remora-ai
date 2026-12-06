import { useEffect, useState } from 'react';
import { ScanEye, Users, FileText, ClipboardCheck, Shield } from 'lucide-react';
import { api } from './api/client';
import RecognizeView from './components/RecognizeView';
import PeopleView from './components/PeopleView';
import IngestView from './components/IngestView';
import ReviewView from './components/ReviewView';

const TABS = [
  { id: 'recognize', label: 'Live Workspace', icon: ScanEye },
  { id: 'people', label: 'People & Enrollment', icon: Users },
  { id: 'ingest', label: 'Notes & Transcripts', icon: FileText },
  { id: 'review', label: 'Review Memories', icon: ClipboardCheck },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('recognize');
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

  return (
    <div className="min-h-screen flex flex-col bg-grain relative">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#040814]/80 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 p-[1px] shadow-sm shadow-cyan-500/20">
              <div className="w-full h-full rounded-[11px] bg-[#070E20] flex items-center justify-center">
                <div className="w-3 h-3 rounded-full bg-gradient-to-tr from-blue-400 to-cyan-300" />
              </div>
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">Remora AI</h1>
              <p className="text-[11px] text-slate-400">Never lose the context.</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-600/20 text-cyan-300 border border-cyan-400/30 shadow-sm'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`} />
                  {tab.label}
                  {tab.id === 'review' && totalPending > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500 text-slate-950">
                      {totalPending}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {health?.face_models_ready ? 'Vision Ready' : 'Checking Vision'} ·{' '}
              {persons.length} Profile{persons.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'recognize' && <RecognizeView persons={persons} />}
        {activeTab === 'people' && <PeopleView persons={persons} onRefresh={refreshData} />}
        {activeTab === 'ingest' && <IngestView persons={persons} onIngested={refreshData} />}
        {activeTab === 'review' && <ReviewView persons={persons} onReviewed={refreshData} />}
      </main>
    </div>
  );
}
