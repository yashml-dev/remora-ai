const API_BASE = '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/') && unauthorizedHandler) {
      unauthorizedHandler();
    }
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore non-JSON error
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => request('/health'),

  authStatus: () => request('/auth/status'),
  register: (payload) =>
    request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  login: (email, securityCode) =>
    request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, security_code: securityCode }),
    }),
  forgotReset: (payload) =>
    request('/auth/forgot-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  logout: () => request('/auth/logout', { method: 'POST' }),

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

  saveSession: (payload) =>
    request('/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  listSessions: (personId) =>
    request(`/sessions${personId ? `?person_id=${encodeURIComponent(personId)}` : ''}`),
  getSession: (sessionId) => request(`/sessions/${sessionId}`),

  listArtifacts: (personId, category) => {
    const params = new URLSearchParams();
    if (personId) params.set('person_id', personId);
    if (category) params.set('category', category);
    const qs = params.toString();
    return request(`/artifacts${qs ? `?${qs}` : ''}`);
  },
  artifactContentUrl: (artifactId) => `${API_BASE}/artifacts/${artifactId}/content`,

  createBackup: () => request('/storage/backup', { method: 'POST' }),
  listBackups: () => request('/storage/backups'),
  restoreBackup: (backupName) =>
    request(`/storage/restore/${encodeURIComponent(backupName)}`, { method: 'POST' }),

  completeMemory: (memoryId, completed) =>
    request(`/memories/${memoryId}/complete`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed }),
    }),

  personTimeline: (personId) => request(`/persons/${personId}/timeline`),

  searchWorkspace: (q, personId, category) => {
    const params = new URLSearchParams({ q });
    if (personId) params.set('person_id', personId);
    if (category) params.set('category', category);
    return request(`/search?${params.toString()}`);
  },
};
