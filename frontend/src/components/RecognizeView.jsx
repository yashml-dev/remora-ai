import { useCallback, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Calendar,
  FileText,
  Sparkles,
  CheckCircle2,
  Loader2,
  UserCheck,
  Search,
} from 'lucide-react';
import { api } from '../api/client';
import WebcamCapture from './WebcamCapture';

const CATEGORY_BADGES = {
  fact: 'bg-blue-500/15 text-blue-200 border-blue-400/30',
  discussion: 'bg-slate-500/20 text-slate-200 border-slate-400/30',
  decision: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30',
  commitment: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
};

export default function RecognizeView({ persons }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [statusState, setStatusState] = useState({
    kind: 'idle', // idle | scanning | verifying | verified | withheld | error
    label: 'Camera Idle',
    detail: 'Start camera for automatic recognition or select a profile below.',
  });
  const [bbox, setBbox] = useState(null);
  const [verifiedPerson, setVerifiedPerson] = useState(null);
  const [contextData, setContextData] = useState(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [manualPersonId, setManualPersonId] = useState('');
  const [query, setQuery] = useState('');

  // Tracks consecutive consistent matches for live auto-recognition (requires >= 2)
  const consecutiveMatchRef = useRef({ personId: null, count: 0 });
  const activePersonIdRef = useRef(null);

  const fetchAndSetContext = useCallback(async (personId, searchQuery = '') => {
    setLoadingContext(true);
    try {
      const ctx = await api.retrieveContext(personId, searchQuery);
      setContextData(ctx);
    } catch (err) {
      setStatusState({
        kind: 'error',
        label: 'Context Unavailable',
        detail: err.message || 'Failed to retrieve approved context.',
      });
    } finally {
      setLoadingContext(false);
    }
  }, []);

  const clearVerifiedContext = useCallback(() => {
    consecutiveMatchRef.current = { personId: null, count: 0 };
    activePersonIdRef.current = null;
    setVerifiedPerson(null);
    setContextData(null);
  }, []);

  const handleCameraStateChange = useCallback(
    (active) => {
      setCameraActive(active);
      setBbox(null);
      if (active) {
        setManualPersonId('');
        clearVerifiedContext();
        setStatusState({
          kind: 'scanning',
          label: 'Scanning',
          detail: 'Looking for a consenting enrolled person...',
        });
      } else {
        clearVerifiedContext();
        setStatusState({
          kind: 'idle',
          label: 'Camera Idle',
          detail: 'Camera stopped. Start camera or use manual fallback below.',
        });
      }
    },
    [clearVerifiedContext]
  );

  // Automatic recognition handler (called every ~2.5s while camera is active)
  const handleAutoFrame = useCallback(
    async (blob) => {
      try {
        const res = await api.recognizeFace(blob);
        setBbox(res.bbox || null);

        if (res.matched && res.person) {
          const pid = res.person.id;
          if (consecutiveMatchRef.current.personId === pid) {
            consecutiveMatchRef.current.count += 1;
          } else {
            consecutiveMatchRef.current = { personId: pid, count: 1 };
          }

          const count = consecutiveMatchRef.current.count;
          if (count < 2) {
            setStatusState({
              kind: 'verifying',
              label: 'Verifying (1/2)',
              detail: 'Confirming consistent identity match before showing context...',
            });
            return;
          }

          // >= 2 consistent matches verified
          setVerifiedPerson(res.person);
          setStatusState({
            kind: 'verified',
            label: `Verified · ${res.person.full_name}`,
            detail: res.reason,
          });

          if (activePersonIdRef.current !== pid) {
            activePersonIdRef.current = pid;
            await fetchAndSetContext(pid, query);
          }
          return;
        }

        // Uncertain, ambiguous, unknown, or person left camera -> hide private context
        clearVerifiedContext();
        if (res.status === 'no_face') {
          setStatusState({
            kind: 'scanning',
            label: 'Scanning',
            detail: 'No face in frame. Waiting for enrolled person...',
          });
        } else {
          setStatusState({
            kind: 'withheld',
            label: `Withheld (${res.status.replace('_', ' ')})`,
            detail: res.reason,
          });
        }
      } catch (err) {
        clearVerifiedContext();
        setBbox(null);
        setStatusState({
          kind: 'error',
          label: 'Recognition Error',
          detail: err.message || 'Network error during recognition.',
        });
      }
    },
    [clearVerifiedContext, fetchAndSetContext, query]
  );

  // Fallback: single uploaded photo recognition
  const handlePhotoUpload = useCallback(
    async (blob) => {
      setManualPersonId('');
      setBbox(null);
      setStatusState({
        kind: 'verifying',
        label: 'Analyzing Photo',
        detail: 'Checking uploaded image against consented profiles...',
      });
      try {
        const res = await api.recognizeFace(blob);
        if (res.matched && res.person) {
          activePersonIdRef.current = res.person.id;
          setVerifiedPerson(res.person);
          setStatusState({
            kind: 'verified',
            label: `Verified · ${res.person.full_name}`,
            detail: res.reason,
          });
          await fetchAndSetContext(res.person.id, query);
        } else {
          clearVerifiedContext();
          setStatusState({
            kind: 'withheld',
            label: `Withheld (${res.status.replace('_', ' ')})`,
            detail: res.reason,
          });
        }
      } catch (err) {
        clearVerifiedContext();
        setStatusState({
          kind: 'error',
          label: 'Upload Error',
          detail: err.message || 'Failed to analyze uploaded photo.',
        });
      }
    },
    [clearVerifiedContext, fetchAndSetContext, query]
  );

  // Fallback: manual profile selection
  const handleManualSelect = async (e) => {
    const pid = e.target.value;
    setManualPersonId(pid);
    if (!pid) {
      clearVerifiedContext();
      setStatusState({
        kind: cameraActive ? 'scanning' : 'idle',
        label: cameraActive ? 'Scanning' : 'Camera Idle',
        detail: cameraActive
          ? 'Looking for a consenting enrolled person...'
          : 'Start camera or select a profile below.',
      });
      return;
    }

    const person = persons.find((p) => p.id === pid) || null;
    activePersonIdRef.current = pid;
    setVerifiedPerson(person);
    setStatusState({
      kind: 'verified',
      label: `Manual · ${person?.full_name || 'Selected'}`,
      detail: 'Displaying approved context via manual profile selection.',
    });
    await fetchAndSetContext(pid, query);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const activeId = verifiedPerson?.id || manualPersonId;
    if (!activeId) return;
    await fetchAndSetContext(activeId, query);
  };

  const approvedMemories = contextData?.memories || [];
  const topMemories = approvedMemories.slice(0, 3);
  const commitments = approvedMemories.filter((m) => m.category === 'commitment').slice(0, 2);

  const badgeTone = {
    idle: 'border-slate-700/80 bg-slate-950/75 text-slate-300',
    scanning: 'border-blue-500/35 bg-slate-950/75 text-blue-200',
    verifying: 'border-cyan-400/40 bg-slate-950/80 text-cyan-200',
    verified: 'border-cyan-400/50 bg-slate-950/80 text-cyan-200',
    withheld: 'border-amber-400/40 bg-amber-950/70 text-amber-200',
    error: 'border-rose-400/40 bg-rose-950/75 text-rose-200',
  }[statusState.kind];

  return (
    <div className="space-y-4">
      {/* Large Camera-First Workspace */}
      <WebcamCapture
        variant="hero"
        autoRecognize={true}
        intervalMs={2500}
        onAutoFrame={handleAutoFrame}
        onCapture={handlePhotoUpload}
        onCameraStateChange={handleCameraStateChange}
        bbox={bbox}
        bboxVerified={statusState.kind === 'verified'}
      >
        {/* Top-Left Floating Recognition Status Pill */}
        <div className="absolute top-4 left-4 z-20 max-w-sm pointer-events-none">
          <div
            className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border backdrop-blur-xl shadow-lg ${badgeTone}`}
          >
            {statusState.kind === 'verified' ? (
              <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
            ) : statusState.kind === 'withheld' || statusState.kind === 'error' ? (
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            ) : statusState.kind === 'scanning' || statusState.kind === 'verifying' ? (
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold tracking-wide">{statusState.label}</div>
              <div className="text-[11px] opacity-80 truncate">{statusState.detail}</div>
            </div>
          </div>
        </div>

        {/* Floating Contextual Glass Flashcard (only rendered when identity is verified or manually selected) */}
        {(verifiedPerson || loadingContext) && (
          <div className="absolute bottom-4 right-4 left-4 sm:left-auto sm:w-[390px] z-20 glass-floating rounded-2xl p-4 text-slate-100 transition-all duration-300">
            {loadingContext && !contextData ? (
              <div className="flex items-center gap-3 py-4 text-xs text-slate-300">
                <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                <span>Retrieving approved memories...</span>
              </div>
            ) : contextData ? (
              <div className="space-y-3">
                {/* Identity Header */}
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        {contextData.person.full_name}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                        <UserCheck className="w-3 h-3" />
                        Verified
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {[contextData.person.role, contextData.person.organization]
                        .filter(Boolean)
                        .join(' · ') || 'Consented Profile'}
                    </p>
                  </div>
                </div>

                {/* Top 3 Relevant Approved Memories */}
                {topMemories.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No approved memories recorded yet for {contextData.person.full_name}.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {topMemories.map((mem) => (
                      <div
                        key={mem.id}
                        className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded-full border font-medium capitalize ${
                              CATEGORY_BADGES[mem.category] || CATEGORY_BADGES.discussion
                            }`}
                          >
                            {mem.category}
                          </span>
                          <div className="flex items-center gap-2 text-slate-400 truncate">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-cyan-400" />
                              {mem.memory_date}
                            </span>
                            {mem.source_title && (
                              <span className="inline-flex items-center gap-1 truncate max-w-[120px]">
                                <FileText className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="truncate">{mem.source_title}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-100 leading-relaxed">{mem.content}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Important Approved Commitments */}
                {commitments.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approved Commitments
                    </div>
                    {commitments.map((c) => (
                      <p key={c.id} className="text-[11px] text-slate-300 leading-snug pl-5">
                        • {c.content}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </WebcamCapture>

      {/* Subtle Bottom Controls: Manual Fallback & Context Filter */}
      <div className="rounded-2xl bg-[#070E20]/85 border border-slate-800/80 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
            Manual Fallback:
          </span>
          <select
            value={manualPersonId}
            onChange={handleManualSelect}
            className="flex-1 max-w-xs rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
          >
            <option value="">— Select a consented profile —</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name} {p.role ? `(${p.role})` : ''}
              </option>
            ))}
          </select>
        </div>

        {(verifiedPerson || manualPersonId) && (
          <form onSubmit={handleSearch} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter memories..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-blue-600/25 text-cyan-300 border border-cyan-400/30 hover:bg-blue-600/35 transition cursor-pointer"
            >
              Filter
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
