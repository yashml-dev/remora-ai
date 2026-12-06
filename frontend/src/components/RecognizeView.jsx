import { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  Calendar,
  FileText,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client';
import WebcamCapture from './WebcamCapture';

const CATEGORY_STYLES = {
  fact: 'bg-sky-50 text-sky-700 border-sky-200',
  discussion: 'bg-slate-100 text-slate-700 border-slate-200',
  decision: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  commitment: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export default function RecognizeView({ persons }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recognition, setRecognition] = useState(null);
  const [contextData, setContextData] = useState(null);
  const [query, setQuery] = useState('');
  const [manualPersonId, setManualPersonId] = useState('');

  const loadContext = async (personId, searchQuery = '') => {
    const ctx = await api.retrieveContext(personId, searchQuery);
    setContextData(ctx);
  };

  const handleRecognize = async (blob) => {
    setBusy(true);
    setError('');
    try {
      const res = await api.recognizeFace(blob);
      setRecognition(res);
      if (res.matched && res.person) {
        setManualPersonId(res.person.id);
        await loadContext(res.person.id, query);
      } else {
        setContextData(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleManualSelect = async (e) => {
    const pid = e.target.value;
    setManualPersonId(pid);
    setError('');
    setRecognition(null);
    if (!pid) {
      setContextData(null);
      return;
    }
    setBusy(true);
    try {
      await loadContext(pid, query);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const activeId = contextData?.person?.id || manualPersonId;
    if (!activeId) return;
    setBusy(true);
    try {
      await loadContext(activeId, query);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Webcam & Identity Verification */}
      <div className="lg:col-span-5 space-y-5">
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#0B192C]">Identity Verification</h2>
              <p className="text-xs text-slate-500">
                Only consenting enrolled profiles are recognized. Uncertain matches are withheld.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-cyan-50 text-cyan-700 border border-cyan-100">
              <Sparkles className="w-3.5 h-3.5" />
              Live Vision
            </span>
          </div>

          <WebcamCapture
            onCapture={handleRecognize}
            actionLabel={busy ? 'Recognizing...' : 'Recognize Person'}
            disabled={busy}
          />

          {error && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {recognition && (
            <div
              className={`rounded-2xl p-4 border ${
                recognition.matched
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-3">
                {recognition.matched ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="text-sm font-semibold">
                    {recognition.matched
                      ? `Verified: ${recognition.person.full_name}`
                      : `Access Withheld (${recognition.status.replace('_', ' ')})`}
                  </div>
                  <p className="text-xs opacity-85">{recognition.reason}</p>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/70">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Manual Identity Selection (Consented Profiles)
            </label>
            <select
              value={manualPersonId}
              onChange={handleManualSelect}
              className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              <option value="">— Select a profile manually —</option>
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} {p.role ? `(${p.role})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Right: Contextual Memory Recall */}
      <div className="lg:col-span-7">
        <div className="glass-card rounded-3xl p-6 min-h-[520px] flex flex-col">
          {!contextData ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-50 to-emerald-50 border border-cyan-100 flex items-center justify-center text-cyan-600 mb-4 animate-pulse-ring">
                <UserCheck className="w-7 h-7" />
              </div>
              <h3 className="text-base font-semibold text-[#0B192C]">
                Awaiting Verified Identity
              </h3>
              <p className="text-sm text-slate-500 max-w-md mt-1.5">
                Scan an enrolled person via webcam or select a profile manually to retrieve approved
                facts, discussions, decisions, and commitments with dates and sources.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/70">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-bold text-[#0B192C]">
                      {contextData.person.full_name}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Consented
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {[contextData.person.role, contextData.person.organization]
                      .filter(Boolean)
                      .join(' · ') || 'Registered Profile'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{contextData.summary}</p>
                </div>

                <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter context..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[#0B192C] text-white hover:bg-[#1E3A5F] transition cursor-pointer"
                  >
                    Search
                  </button>
                </form>
              </div>

              {contextData.memories.length === 0 ? (
                <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-6 text-center text-sm text-slate-500">
                  No approved memories found for {contextData.person.full_name} yet. Add meeting
                  notes or transcripts and approve extracted items.
                </div>
              ) : (
                <div className="space-y-3">
                  {contextData.memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="glass-subtle rounded-2xl p-4 hover:border-cyan-300/70 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
                            CATEGORY_STYLES[mem.category] || CATEGORY_STYLES.discussion
                          }`}
                        >
                          {mem.category}
                        </span>
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-cyan-600" />
                            {mem.memory_date}
                          </span>
                          {mem.source_title && (
                            <span className="inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-slate-400" />
                              {mem.source_title}
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-[#0B192C] leading-relaxed">{mem.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
