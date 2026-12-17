import { useState } from 'react';
import { api, DEMO_TARGET_URL } from '../api/client.js';
import { usePolling } from '../hooks/usePolling.js';

export function ServicesPage() {
  const { data: services, loading, error, refresh } = usePolling(
    (signal) => api.getServices(signal),
    10000
  );

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [healthUrl, setHealthUrl] = useState('');
  const [l1Name, setL1Name] = useState('Aarav Sharma');
  const [l1Contact, setL1Contact] = useState('aarav@vigil.dev');
  const [formMsg, setFormMsg] = useState('');
  const [formErr, setFormErr] = useState('');
  const [chaosMsg, setChaosMsg] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    setFormErr('');
    setFormMsg('');
    try {
      await api.createService({
        name,
        slug,
        healthCheck: {
          enabled: Boolean(healthUrl.trim()),
          url: healthUrl.trim() || null,
        },
        escalationPolicy: {
          escalateAfterSeconds: 30,
          levels: [
            {
              level: 1,
              responderName: l1Name,
              role: 'Primary On-Call',
              contact: l1Contact,
            },
          ],
        },
      });
      setName('');
      setSlug('');
      setHealthUrl('');
      setFormMsg('Service created.');
      await refresh();
    } catch (err) {
      setFormErr(err.message);
    }
  }

  async function triggerChaos(state) {
    setChaosMsg('');
    try {
      const res = await fetch(`${DEMO_TARGET_URL}/chaos/${state}`, { method: 'POST' });
      const data = await res.json();
      setChaosMsg(`Demo target set to ${data.state}`);
    } catch (err) {
      setChaosMsg(`Failed to reach demo-target: ${err.message}`);
    }
  }

  return (
    <div className="page">
      <h1>Services and Policies</h1>

      <section className="panel">
        <h2>Demo Target Chaos Controls</h2>
        <p className="muted">Controls the simulated service at {DEMO_TARGET_URL}</p>
        <div className="actions">
          <button type="button" onClick={() => triggerChaos('HEALTHY')}>
            Set HEALTHY
          </button>
          <button type="button" onClick={() => triggerChaos('SLOW')}>
            Set SLOW (1500ms)
          </button>
          <button type="button" onClick={() => triggerChaos('DOWN')}>
            Set DOWN (500)
          </button>
        </div>
        {chaosMsg && <p className="msg-ok">{chaosMsg}</p>}
      </section>

      <section className="panel">
        <h2>Registered Services</h2>
        {loading && !services && <p>Loading services...</p>}
        {error && <p className="msg-err">{error}</p>}
        {services && services.length === 0 && <p>No services registered yet.</p>}
        {services &&
          services.map((svc) => (
            <div key={svc._id} className="service-card">
              <div className="service-header">
                <div>
                  <strong>{svc.name}</strong> (<code>{svc.slug}</code>)
                </div>
                <span className={`badge badge-${(svc.healthCheck?.lastStatus || 'HEALTHY').toLowerCase()}`}>
                  {svc.healthCheck?.lastStatus || 'HEALTHY'}
                </span>
              </div>
              <p className="muted">{svc.description || 'No description'}</p>
              <p>
                Health Check:{' '}
                {svc.healthCheck?.enabled && svc.healthCheck?.url
                  ? svc.healthCheck.url
                  : 'Webhook only'}
              </p>
              <details>
                <summary>Webhook curl snippet</summary>
                <pre className="code-block">
                  {`curl -X POST http://localhost:5000/api/v1/webhooks/alerts \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${svc.apiKey}" \\
  -d '{"serviceSlug":"${svc.slug}","title":"Service error spike","severity":"CRIT"}'`}
                </pre>
              </details>
            </div>
          ))}
      </section>

      <section className="panel">
        <h2>Register Service</h2>
        <form onSubmit={handleCreate} className="form-grid">
          <label className="field">
            <span>Name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Slug (kebab-case)</span>
            <input required value={slug} onChange={(e) => setSlug(e.target.value)} />
          </label>
          <label className="field">
            <span>Health Check URL (optional)</span>
            <input
              value={healthUrl}
              onChange={(e) => setHealthUrl(e.target.value)}
              placeholder="http://localhost:4001/health"
            />
          </label>
          <label className="field">
            <span>L1 Responder Name</span>
            <input required value={l1Name} onChange={(e) => setL1Name(e.target.value)} />
          </label>
          <label className="field">
            <span>L1 Contact</span>
            <input required value={l1Contact} onChange={(e) => setL1Contact(e.target.value)} />
          </label>
          <button type="submit">Create Service</button>
        </form>
        {formMsg && <p className="msg-ok">{formMsg}</p>}
        {formErr && <p className="msg-err">{formErr}</p>}
      </section>
    </div>
  );
}
