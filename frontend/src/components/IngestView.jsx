import { useState } from 'react';
import { api } from '../api/client';
import { FigmaIcon } from './FigmaIcon';

export default function IngestView({ persons, onIngested, onOpenReview }) {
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
          throw new Error('Paste meeting notes/transcript or choose a .txt/.md file.');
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
    <main className="content-page">
      <div className="page-header">
        <div>
          <span className="eyebrow">Source ingestion</span>
          <h1>Notes &amp; transcripts.</h1>
          <p>
            Preserve original meeting notes or introduction transcripts in SQLite and extract
            structured candidate memories for human review.
          </p>
        </div>
      </div>

      <div className="ingest-grid">
        <form onSubmit={handleSubmit} className="panel-card">
          <div className="form-grid">
            <label>
              Person *
              <select
                value={activePersonId}
                onChange={(e) => setPersonId(e.target.value)}
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.id})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Source type
              <select value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
                <option value="introduction">Introduction transcript</option>
                <option value="meeting_notes">Meeting notes</option>
                <option value="transcript">Meeting transcript</option>
              </select>
            </label>

            <label>
              Source title *
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Founder Introduction Transcript"
              />
            </label>

            <label>
              Interaction date *
              <input
                type="date"
                required
                value={interactionDate}
                onChange={(e) => setInteractionDate(e.target.value)}
              />
            </label>

            <label className="wide">
              Notes or transcript text
              <textarea
                rows={7}
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                disabled={Boolean(file)}
                placeholder="Paste introduction transcript or meeting notes here..."
              />
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              marginTop: '16px',
              flexWrap: 'wrap',
            }}
          >
            <label className="secondary-button" style={{ cursor: 'pointer' }}>
              <FigmaIcon name="upload" size={14} />
              {file ? file.name : 'Upload .txt / .md / .pdf'}
              <input
                type="file"
                accept=".txt,.md,.pdf,.json,.csv,text/plain,text/markdown,application/pdf,application/json,text/csv"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            {file && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => setFile(null)}
              >
                Clear file
              </button>
            )}

            <button
              type="submit"
              disabled={busy || !activePersonId}
              className="primary-button"
              style={{ marginLeft: 'auto' }}
            >
              <FigmaIcon name="memory" size={14} />
              {busy ? 'Extracting...' : 'Save & extract memories'}
            </button>
          </div>

          {error && (
            <p style={{ color: '#ff7d88', fontSize: '11px', marginTop: '14px' }}>{error}</p>
          )}
        </form>

        <div className="panel-card">
          <span className="eyebrow">Extraction preview</span>
          <h3 style={{ font: '400 24px var(--serif)', margin: '8px 0 12px' }}>
            {result ? `${result.extracted_memories.length} candidate memories` : 'Awaiting source'}
          </h3>

          {!result ? (
            <p style={{ color: 'var(--muted)', fontSize: '11px', lineHeight: 1.7 }}>
              Submitted sources are stored verbatim and parsed into candidate facts, discussions,
              decisions, and commitments. Nothing becomes trusted context until approved in Memories.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <p style={{ color: '#73ddb0', fontSize: '11px', margin: 0 }}>
                Saved <b>{result.source.title}</b> ({result.source.interaction_date}) via{' '}
                <code>{result.extractor_provider}</code>.
              </p>
              <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {result.extracted_memories.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: '6px',
                      padding: '10px 12px',
                      background: 'rgba(255,255,255,.02)',
                    }}
                  >
                    <span className="eyebrow" style={{ fontSize: '8px', color: 'var(--cyan)' }}>
                      {m.category}
                    </span>
                    <p style={{ margin: '5px 0 0', fontSize: '11px', color: 'var(--white)', lineHeight: 1.5 }}>
                      {m.content}
                    </p>
                  </div>
                ))}
              </div>
              {onOpenReview && (
                <button type="button" className="primary-button" onClick={onOpenReview}>
                  Review in Memories <FigmaIcon name="arrow" size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
