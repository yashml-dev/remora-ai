import { useState } from 'react';
import { UserPlus, ShieldCheck, ShieldOff, ScanFace, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import WebcamCapture from './WebcamCapture';

export default function PeopleView({ persons, onRefresh }) {
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [notes, setNotes] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState(persons[0]?.id || '');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedPerson = persons.find((p) => p.id === selectedPersonId) || persons[0] || null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const created = await api.createPerson({
        full_name: fullName,
        role,
        organization,
        notes,
        consent_given: consentGiven,
      });
      setFullName('');
      setRole('');
      setOrganization('');
      setNotes('');
      setConsentGiven(false);
      setSelectedPersonId(created.id);
      setStatusMsg(`Registered ${created.full_name} (${created.id}).`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleConsent = async (person) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const updated = await api.updatePerson(person.id, {
        consent_given: !person.consent_given,
      });
      setStatusMsg(
        updated.consent_given
          ? `Consent enabled for ${updated.full_name}.`
          : `Consent revoked for ${updated.full_name}; stored face embeddings removed.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollFace = async (blob, sourceLabel) => {
    if (!selectedPerson) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.enrollFace(selectedPerson.id, blob, sourceLabel);
      setStatusMsg(res.message);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (person) => {
    setBusy(true);
    setErrorMsg('');
    try {
      await api.deletePerson(person.id);
      if (selectedPersonId === person.id) setSelectedPersonId('');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Register Person + List */}
      <div className="lg:col-span-6 space-y-6">
        <form onSubmit={handleCreate} className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-cyan-600" />
            <h2 className="text-lg font-semibold text-[#0B192C]">Register Person</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name *"
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role (e.g., Founder)"
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>

          <input
            type="text"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Organization"
            className="w-full rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional profile notes"
            className="w-full rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
          />

          <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-cyan-50/60 border border-cyan-100 rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
            />
            <span>
              <strong>Explicit Consent:</strong> This person has consented to face enrollment and
              person-scoped memory storage.
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl text-sm font-medium bg-[#0B192C] text-white hover:bg-[#1E3A5F] disabled:opacity-50 transition cursor-pointer"
          >
            {busy ? 'Saving...' : 'Create Profile'}
          </button>
        </form>

        <div className="glass-card rounded-3xl p-6 space-y-3">
          <h3 className="text-base font-semibold text-[#0B192C]">Registered Profiles</h3>
          <div className="space-y-2.5">
            {persons.map((p) => {
              const active = selectedPerson?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPersonId(p.id)}
                  className={`rounded-2xl p-4 border transition cursor-pointer ${
                    active
                      ? 'bg-cyan-50/70 border-cyan-300'
                      : 'bg-white/70 border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#0B192C]">{p.full_name}</span>
                        <span className="text-[11px] font-mono text-slate-400">{p.id}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {[p.role, p.organization].filter(Boolean).join(' · ') || 'No role set'}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-slate-600">
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                          {p.embedding_count} face sample(s)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                          {p.approved_memory_count} approved
                        </span>
                        {p.pending_memory_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700">
                            {p.pending_memory_count} pending
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleConsent(p);
                        }}
                        title={p.consent_given ? 'Revoke consent' : 'Grant consent'}
                        className={`p-2 rounded-xl border text-xs transition cursor-pointer ${
                          p.consent_given
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      >
                        {p.consent_given ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <ShieldOff className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(p);
                        }}
                        title="Delete profile"
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Face Enrollment */}
      <div className="lg:col-span-6">
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ScanFace className="w-5 h-5 text-cyan-600" />
              <h2 className="text-lg font-semibold text-[#0B192C]">Face Enrollment</h2>
            </div>
            {selectedPerson && (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {selectedPerson.full_name}
              </span>
            )}
          </div>

          {statusMsg && (
            <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          {!selectedPerson ? (
            <p className="text-sm text-slate-500">Select or register a person first.</p>
          ) : !selectedPerson.consent_given ? (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
              Face enrollment is locked for <strong>{selectedPerson.full_name}</strong> until
              explicit consent is enabled using the shield button on their profile card.
            </div>
          ) : (
            <WebcamCapture
              onCapture={handleEnrollFace}
              actionLabel={busy ? 'Enrolling...' : 'Enroll Face Sample'}
              disabled={busy}
            />
          )}
        </div>
      </div>
    </div>
  );
}
