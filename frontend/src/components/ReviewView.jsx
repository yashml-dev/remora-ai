import { useEffect, useState } from 'react';
import { Check, X, ClipboardCheck, Calendar, FileText } from 'lucide-react';
import { api } from '../api/client';

export default function ReviewView({ persons, onReviewed }) {
  const [filterPerson, setFilterPerson] = useState('');
  const [filterStatus, setFilterStatus] = useState('pending');
  const [memories, setMemories] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState(false);

  const loadMemories = async () => {
    const data = await api.listMemories(filterPerson || undefined, filterStatus || undefined);
    setMemories(data);
  };

  useEffect(() => {
    loadMemories();
  }, [filterPerson, filterStatus]);

  const personMap = Object.fromEntries(persons.map((p) => [p.id, p.full_name]));

  const handleDecision = async (mem, decision) => {
    setBusy(true);
    try {
      const payload = {
        status: decision,
        content: editingId === mem.id ? editText : undefined,
      };
      await api.reviewMemory(mem.id, payload);
      setEditingId(null);
      await loadMemories();
      if (onReviewed) await onReviewed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-card rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/70">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-cyan-600" />
          <div>
            <h2 className="text-lg font-semibold text-[#0B192C]">Review Extracted Memories</h2>
            <p className="text-xs text-slate-500">
              Only approved memories are retrieved when a person is recognized.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterPerson}
            onChange={(e) => setFilterPerson(e.target.value)}
            className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="">All People</option>
            {persons.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="">All Statuses</option>
          </select>
        </div>
      </div>

      {memories.length === 0 ? (
        <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-8 text-center text-sm text-slate-500">
          No memories in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {memories.map((mem) => (
            <div key={mem.id} className="glass-subtle rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#0B192C]">
                    {personMap[mem.person_id] || mem.person_id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200 capitalize">
                    {mem.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-white border border-slate-200 text-slate-600 capitalize">
                    {mem.status}
                  </span>
                </div>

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

              {editingId === mem.id ? (
                <textarea
                  rows={2}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full rounded-xl bg-white border border-cyan-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
              ) : (
                <p className="text-sm text-[#0B192C] leading-relaxed">{mem.content}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision(mem, 'approved')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision(mem, 'rejected')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-50 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Reject
                </button>
                {editingId !== mem.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(mem.id);
                      setEditText(mem.content);
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:text-[#0B192C] cursor-pointer"
                  >
                    Edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
