const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';
export const DEMO_TARGET_URL = import.meta.env.VITE_DEMO_TARGET_URL || 'http://localhost:4001';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const err = payload?.error || {};
    throw new ApiError(
      response.status,
      err.code || 'REQUEST_FAILED',
      err.message || `Request failed with status ${response.status}`,
      err.details
    );
  }

  return payload.data;
}

export const api = {
  getIncidents: (params = {}, signal) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== '') qs.set(key, String(val));
    });
    const query = qs.toString();
    return request(`/incidents${query ? `?${query}` : ''}`, { signal });
  },
  getMetrics: (signal) => request('/incidents/metrics', { signal }),
  getIncidentById: (id, signal) => request(`/incidents/${id}`, { signal }),
  acknowledgeIncident: (id, actor) =>
    request(`/incidents/${id}/acknowledge`, { method: 'PATCH', body: { actor } }),
  resolveIncident: (id, actor, rootCause) =>
    request(`/incidents/${id}/resolve`, { method: 'PATCH', body: { actor, rootCause } }),
  addNote: (id, actor, message) =>
    request(`/incidents/${id}/notes`, { method: 'POST', body: { actor, message } }),
  getServices: (signal) => request('/services', { signal }),
  createService: (data) => request('/services', { method: 'POST', body: data }),
  updateService: (id, data) => request(`/services/${id}`, { method: 'PUT', body: data }),
  getEvents: (signal) => request('/events', { signal }),
  getStatus: (signal) => request('/status', { signal }),
  sendWebhook: (apiKey, payload) =>
    request('/webhooks/alerts', {
      method: 'POST',
      headers: { 'x-api-key': apiKey },
      body: payload,
    }),
};
