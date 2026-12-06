import { useState } from 'react';
import { FilePlus2, Upload, Sparkles } from 'lucide-react';
import { api } from '../api/client';

export default function IngestView({ persons, onIngested }) {
  const today = new Date().toISOString().slice(0, 10);
  const [personId, setPersonId] = useState(persons[0]?.id || '');
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState('introduction');
  const [interactionDate, setInteractionDate] = useState(today);
  const [rawContent, setRawContent] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const activePersonId = personId || persons[0]?.id || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activePersonId || !title.trim()) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      let res;
      if (file) {
        const form = new FormData();
        form.append('person_id', activePersonId);
        form.append('title', title.trim());
        form.append('source_type', sourceType);
        form.append('interaction_date', interactionDate);
        form.append('auto_extract', 'true');
        form.append('file', file);
        res = await api.uploadSourceFile(form);
      } else {
        if (!rawContent.trim()) {
          throw new Error('Paste meeting notes/transcript or choose a text file.');
        }
        res = await api.ingestSource({
          person_id: activePersonId,
          title: title.trim(),
          source_type: sourceType,
          interaction_date: interactionDate,
          raw_content: rawContent.trim(),
          auto_extract: true,
        });
      }
      setResult(res);
      setTitle('');
      setRawContent('');
      setFile(null);
      if (onIngested) await onIngested();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSubmit} className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FilePlus2 className="w-5 h-5 text-cyan-600" />
            <h2 className="text-lg font-semibold text-[#0B192C]">Add Notes or Transcript</h2>
          </div>
          <span className="text-xs text-slate-500">Preserves original source</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Person *</label>
            <select
              value={activePersonId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              {persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Source Type</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
              className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              <option value="introduction">Introduction Transcript</option>
              <option value="meeting_notes">Meeting Notes</option>
              <option value="transcript">Meeting Transcript</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Source Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Founder Introduction Transcript"
              className="w-full rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date *</label>
            <input
              type="date"
              required
              value={interactionDate}
              onChange={(e) => setInteractionDate(e.target.value)}
              className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Notes or Transcript Text
          </label>
          <textarea
            rows={7}
            value={rawContent}
            onChange={(e) => setRawContent(e.target.value)}
            disabled={Boolean(file)}
            placeholder="Paste introduction transcript or meeting notes here..."
            className="w-full rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:bg-slate-50"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer">
            <Upload className="w-4 h-4 text-cyan-600" />
            {file ? file.name : 'Or Upload .txt / .md File'}
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          {file && (
            <button
              type="button"
              onClick={() => setFile(null)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Clear file
            </button>
          )}
        </div>

        {error && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !activePersonId}
          className="w-full py-2.5 rounded-xl text-sm font-medium bg-[#0B192C] text-white hover:bg-[#1E3A5F] disabled:opacity-50 transition cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4 text-cyan-300" />
          {busy ? 'Ingesting & Extracting...' : 'Save Source & Extract Memories'}
        </button>
      </form>

      <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-[#0B192C]">Extraction Preview</h3>
        {!result ? (
          <p className="text-sm text-slate-500">
            Submitted notes and transcripts are stored verbatim and parsed into candidate facts,
            discussions, decisions, and commitments. Nothing is exposed until you approve it in the
            Review tab.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900">
              Saved <strong>{result.source.title}</strong> ({result.source.interaction_date}).
              Extracted <strong>{result.extracted_memories.length}</strong> candidate memories via{' '}
              <code>{result.extractor_provider}</code>.
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {result.extracted_memories.map((m) => (
                <div key={m.id} className="glass-subtle rounded-xl p-3 space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200 capitalize">
                    {m.category}
                  </span>
                  <p className="text-xs text-slate-800">{m.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
