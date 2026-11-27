/*
 * api.js — the only place that talks to the server. Every helper resolves with
 * the parsed JSON body and rejects with an Error carrying `code`/`status` from
 * the documented `{ error: { code, message } }` shape (API.md).
 */

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  let body = null;
  try {
    body = await res.json();
  } catch (err) {
    console.error('[api] response was not JSON', path, err);
  }

  if (!res.ok) {
    const error = new Error(body?.error?.message || `Request failed (${res.status})`);
    error.code = body?.error?.code || 'HTTP_ERROR';
    error.status = res.status;
    throw error;
  }

  return body;
}

function withQuery(path, params = {}) {
  const search = new URLSearchParams();
  for (const key of Object.keys(params)) {
    const value = params[key];
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export const api = {
  getHealth: () => request('/api/health'),

  getProfile: () => request('/api/profile'),

  updateProfile: (patch) => request('/api/profile', { method: 'PUT', body: JSON.stringify(patch) }),

  getDoses: (params) => request(withQuery('/api/doses', params)),

  getSummary: () => request('/api/doses/summary'),

  callStart: (payload = {}) => request('/api/call/start', { method: 'POST', body: JSON.stringify(payload) }),

  callTurn: (payload) => request('/api/call/turn', { method: 'POST', body: JSON.stringify(payload) }),

  callInbound: (payload) => request('/api/call/inbound', { method: 'POST', body: JSON.stringify(payload) }),

  getAlerts: () => request('/api/alerts'),

  ackAlert: (id) => request(`/api/alerts/${encodeURIComponent(id)}/ack`, { method: 'POST' }),

  resetDemo: () => request('/api/demo/reset', { method: 'POST' })
};
