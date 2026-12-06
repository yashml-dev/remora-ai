import { useEffect, useState } from 'react';
import { ScanEye, Users, FileText, ClipboardCheck, Shield } from 'lucide-react';
import { api } from './api/client';
import RecognizeView from './components/RecognizeView';
import PeopleView from './components/PeopleView';
import IngestView from './components/IngestView';
import ReviewView from './components/ReviewView';

const TABS = [
  { id: 'recognize', label: 'Recognize & Recall', icon: ScanEye },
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
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-white/75 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0B192C] to-[#1E3A5F] flex items-center justify-center shadow-sm">
              <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-tr from-cyan-400 to-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#0B192C]">Remora AI</h1>
              <p className="text-[11px] text-slate-500">Never lose the context.</p>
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
                      ? 'bg-[#0B192C] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/90 hover:text-[#0B192C]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`} />
                  {tab.label}
                  {tab.id === 'review' && totalPending > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500 text-white">
                      {totalPending}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {health?.face_models_ready ? 'Vision Ready' : 'Checking Vision'} ·{' '}
              {persons.length} Profile{persons.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'recognize' && <RecognizeView persons={persons} />}
        {activeTab === 'people' && <PeopleView persons={persons} onRefresh={refreshData} />}
        {activeTab === 'ingest' && <IngestView persons={persons} onIngested={refreshData} />}
        {activeTab === 'review' && <ReviewView persons={persons} onReviewed={refreshData} />}
      </main>
    </div>
  );
}
