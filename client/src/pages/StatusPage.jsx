import { api } from '../api/client.js';
import { usePolling } from '../hooks/usePolling.js';

export function StatusPage() {
  const { data, loading, error } = usePolling((signal) => api.getStatus(signal), 5000);

  if (loading && !data) return <p>Loading status...</p>;
  if (error) return <p className="msg-err">{error}</p>;

  return (
    <div className="page">
      <h1>System Status</h1>
      <div className={`status-banner status-${(data?.overallStatus || 'OPERATIONAL').toLowerCase()}`}>
        Overall Status: <strong>{data?.overallStatus}</strong>
      </div>

      <section className="panel">
        <h2>Services</h2>
        {(data?.services || []).map((svc) => (
          <div key={svc._id} className="service-card">
            <div className="service-header">
              <strong>{svc.name}</strong>
              <span className={`badge badge-${(svc.healthCheck?.lastStatus || 'HEALTHY').toLowerCase()}`}>
                {svc.healthCheck?.lastStatus || 'HEALTHY'}
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>Active Incidents</h2>
        {data?.activeIncidents?.length === 0 ? (
          <p>No active incidents.</p>
        ) : (
          <ul>
            {data.activeIncidents.map((inc) => (
              <li key={inc._id}>
                [{inc.severity}] {inc.incidentKey} - {inc.title} ({inc.status})
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
