const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => request('/health'),

  listPersons: () => request('/persons'),
  createPerson: (payload) =>
    request('/persons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updatePerson: (personId, payload) =>
    request(`/persons/${personId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deletePerson: (personId) =>
    request(`/persons/${personId}`, { method: 'DELETE' }),

  enrollFace: (personId, blob, sourceLabel = 'webcam') => {
    const form = new FormData();
    form.append('file', blob, 'face.jpg');
    form.append('source_label', sourceLabel);
    return request(`/identity/enroll/${personId}`, {
      method: 'POST',
      body: form,
    });
  },

  recognizeFace: (blob) => {
    const form = new FormData();
    form.append('file', blob, 'frame.jpg');
    return request('/identity/recognize', {
      method: 'POST',
      body: form,
    });
  },

  listSources: (personId) =>
    request(`/sources${personId ? `?person_id=${encodeURIComponent(personId)}` : ''}`),

  ingestSource: (payload) =>
    request('/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  uploadSourceFile: (formData) =>
    request('/sources/upload', {
      method: 'POST',
      body: formData,
    }),

  listMemories: (personId, status) => {
    const params = new URLSearchParams();
    if (personId) params.set('person_id', personId);
    if (status) params.set('status', status);
    const qs = params.toString();
    return request(`/memories${qs ? `?${qs}` : ''}`);
  },

  reviewMemory: (memoryId, payload) =>
    request(`/memories/${memoryId}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  retrieveContext: (personId, query = '') => {
    const qs = query.trim() ? `?query=${encodeURIComponent(query.trim())}` : '';
    return request(`/context/${personId}${qs}`);
  },
};
