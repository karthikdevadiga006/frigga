import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { usePolling } from '../hooks/usePolling.js';

export function ConsolePage() {
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [search, setSearch] = useState('');

  const { data: services } = usePolling((signal) => api.getServices(signal), 15000);
  const { data: metrics } = usePolling((signal) => api.getMetrics(signal), 5000);
  const { data: events } = usePolling((signal) => api.getEvents(signal), 5000);
  const {
    data: incidentsData,
    loading,
    error,
  } = usePolling(
    (signal) => api.getIncidents({ status, severity, serviceId, search }, signal),
    5000,
    [status, severity, serviceId, search]
  );

  const incidents = incidentsData?.items || [];

  return (
    <div className="page">
      <h1>Incident Console</h1>

      <section className="kpi-grid" aria-label="Incident Metrics">
        <div className="kpi-card">
          <span className="kpi-label">Open CRIT</span>
          <strong className="kpi-value">{metrics?.openCritCount ?? '-'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Open WARN</span>
          <strong className="kpi-value">{metrics?.openWarnCount ?? '-'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Suppressed Alerts</span>
          <strong className="kpi-value">{metrics?.suppressedAlerts ?? '-'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Avg MTTA / MTTR</span>
          <strong className="kpi-value">
            {metrics?.avgMttaSeconds ?? '-'}s / {metrics?.avgMttrSeconds ?? '-'}s
          </strong>
        </div>
      </section>

      <section className="filters" aria-label="Filter incidents">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="">All Statuses</option>
          <option value="TRIGGERED">TRIGGERED</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>

        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          aria-label="Severity filter"
        >
          <option value="">All Severities</option>
          <option value="CRIT">CRIT</option>
          <option value="WARN">WARN</option>
        </select>

        <select
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          aria-label="Service filter"
        >
          <option value="">All Services</option>
          {(services || []).map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>

        <input
          type="search"
          placeholder="Search key or title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search incidents"
        />
      </section>

      <section className="console-split">
        <div className="panel">
          <h2>Incidents</h2>
          {loading && !incidentsData && <p>Loading incidents...</p>}
          {error && <p className="msg-err">{error}</p>}
          {!loading && !error && incidents.length === 0 && <p>No incidents match the current filters.</p>}
          {incidents.length > 0 && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>Service</th>
                  <th>Title</th>
                  <th>Level</th>
                  <th>Alerts</th>
                  <th>Assigned</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc._id}>
                    <td>
                      <Link to={`/incidents/${inc._id}`}>{inc.incidentKey}</Link>
                    </td>
                    <td>
                      <span className={`badge badge-${inc.severity.toLowerCase()}`}>
                        {inc.severity}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${inc.status.toLowerCase()}`}>{inc.status}</span>
                    </td>
                    <td>{inc.serviceId?.name || 'Unknown'}</td>
                    <td>
                      <Link to={`/incidents/${inc._id}`}>{inc.title}</Link>
                      {inc.isFlapping && <span className="badge badge-warn"> FLAPPING</span>}
                    </td>
                    <td>L{inc.currentEscalationLevel}</td>
                    <td>{inc.alertCount}</td>
                    <td>{inc.assignedTo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <aside className="panel">
          <h2>INFO Activity Feed</h2>
          {!events && <p>Loading events...</p>}
          {events && events.length === 0 && <p>No informational events yet.</p>}
          {events && events.length > 0 && (
            <ul className="event-list">
              {events.map((ev) => (
                <li key={ev._id}>
                  <strong>{ev.serviceId?.name || 'Service'}</strong>: {ev.title}
                  <div className="muted">{new Date(ev.createdAt).toLocaleString()}</div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>
    </div>
  );
}
