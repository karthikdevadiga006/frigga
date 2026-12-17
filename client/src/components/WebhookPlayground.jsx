import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

export function WebhookPlayground({ onClose }) {
  const [services, setServices] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getServices()
      .then((list) => {
        setServices(list);
        if (list.length > 0) {
          setSelectedSlug(list[0].slug);
        }
      })
      .catch((err) => setErrorMsg(err.message));
  }, []);

  const currentService = services.find((s) => s.slug === selectedSlug);

  async function fire(label, fn) {
    if (!currentService) return;
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const msg = await fn(currentService);
      setStatusMsg(`${label}: ${msg}`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="drawer-backdrop" role="dialog" aria-label="Webhook Playground">
      <div className="drawer">
        <div className="drawer-header">
          <h2>Webhook Playground</h2>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>

        <label className="field">
          <span>Target Service</span>
          <select value={selectedSlug} onChange={(e) => setSelectedSlug(e.target.value)}>
            {services.map((s) => (
              <option key={s._id} value={s.slug}>
                {s.name} ({s.slug})
              </option>
            ))}
          </select>
        </label>

        <div className="playground-actions">
          <button
            type="button"
            disabled={busy || !currentService}
            onClick={() =>
              fire('Single CRIT', async (svc) => {
                const res = await api.sendWebhook(svc.apiKey, {
                  serviceSlug: svc.slug,
                  title: 'Database connection pool exhausted',
                  severity: 'CRIT',
                  category: 'RESOURCE',
                });
                return `${res.action} (${res.incident.incidentKey})`;
              })
            }
          >
            Fire Single CRIT
          </button>

          <button
            type="button"
            disabled={busy || !currentService}
            onClick={() =>
              fire('5x Alert Storm', async (svc) => {
                const payload = {
                  serviceSlug: svc.slug,
                  title: 'Gateway 502 spike',
                  severity: 'CRIT',
                  category: 'AVAILABILITY',
                  fingerprint: `${svc.slug}:gateway-502`,
                };
                const results = await Promise.all(
                  Array.from({ length: 5 }, () => api.sendWebhook(svc.apiKey, payload))
                );
                const last = results[results.length - 1];
                return `1 incident (${last.incident.incidentKey}) with alertCount=${last.incident.alertCount}`;
              })
            }
          >
            Fire 5x Alert Storm
          </button>

          <button
            type="button"
            disabled={busy || !currentService}
            onClick={() =>
              fire('WARN Alert', async (svc) => {
                const res = await api.sendWebhook(svc.apiKey, {
                  serviceSlug: svc.slug,
                  title: 'TLS certificate expires in 7 days',
                  severity: 'WARN',
                  category: 'SECURITY',
                });
                return `${res.action} (${res.incident.incidentKey})`;
              })
            }
          >
            Fire Security WARN
          </button>

          <button
            type="button"
            disabled={busy || !currentService}
            onClick={() =>
              fire('Deploy INFO', async (svc) => {
                const res = await api.sendWebhook(svc.apiKey, {
                  serviceSlug: svc.slug,
                  title: 'Deployed release v2.5.0',
                  severity: 'INFO',
                  category: 'RESOURCE',
                });
                return res.action;
              })
            }
          >
            Send Deploy INFO
          </button>

          <button
            type="button"
            disabled={busy || !currentService}
            onClick={() =>
              fire('Recovery Signal', async (svc) => {
                const res = await api.sendWebhook(svc.apiKey, {
                  serviceSlug: svc.slug,
                  title: 'Gateway 502 spike',
                  severity: 'CRIT',
                  category: 'AVAILABILITY',
                  fingerprint: `${svc.slug}:gateway-502`,
                  isRecovery: true,
                });
                return res.action;
              })
            }
          >
            Send Recovery (Gateway 502)
          </button>
        </div>

        {statusMsg && <p className="msg-ok">{statusMsg}</p>}
        {errorMsg && <p className="msg-err">{errorMsg}</p>}
      </div>
    </aside>
  );
}
