import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { usePolling } from '../hooks/usePolling.js';

export function LandingPage() {
  const { data: metrics } = usePolling((signal) => api.getMetrics(signal), 10000);
  const { data: status } = usePolling((signal) => api.getStatus(signal), 10000);

  return (
    <div className="page landing-page">
      <section className="hero-card">
        <div className="hero-badge">MERN Incident Command</div>
        <h1>Detect outages early. Stop alert storms.</h1>
        <p className="hero-sub">
          Vigil ingests alerts from health checks and webhooks, collapses duplicate pages into one
          incident, escalates unacknowledged criticals automatically, and tracks MTTA and MTTR.
        </p>

        <div className="actions">
          <Link to="/console" className="btn-link btn-accent">
            Open Incident Console
          </Link>
          <Link to="/services" className="btn-link">
            Services & Chaos Controls
          </Link>
          <Link to="/status" className="btn-link">
            Public Status
          </Link>
        </div>
      </section>

      <section className="kpi-grid" aria-label="Live Platform Snapshot">
        <div className="kpi-card">
          <span className="kpi-label">System Status</span>
          <strong className="kpi-value">{status?.overallStatus ?? 'OPERATIONAL'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Open CRIT</span>
          <strong className="kpi-value">{metrics?.openCritCount ?? '-'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Open WARN</span>
          <strong className="kpi-value">{metrics?.openWarnCount ?? '-'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Alerts Suppressed</span>
          <strong className="kpi-value">{metrics?.suppressedAlerts ?? '-'}</strong>
        </div>
      </section>

      <section className="feature-grid" aria-label="Core Capabilities">
        <div className="panel">
          <h3>Fingerprint Deduplication</h3>
          <p className="muted">
            Concurrent identical alerts collapse into a single open incident via a MongoDB partial
            unique index, incrementing alertCount without paging twice.
          </p>
        </div>
        <div className="panel">
          <h3>L1 to L3 Auto-Escalation</h3>
          <p className="muted">
            Unacknowledged CRIT incidents escalate on schedule using conditional atomic updates so
            acknowledgements and escalations never collide.
          </p>
        </div>
        <div className="panel">
          <h3>Health Poller & Recovery</h3>
          <p className="muted">
            Monitors service endpoints every 10s, separates downtime from high latency, and
            auto-resolves TRIGGERED incidents when health returns.
          </p>
        </div>
        <div className="panel">
          <h3>War Room & Metrics</h3>
          <p className="muted">
            Acknowledge, post investigation notes, inspect dispatch logs, and resolve with a
            required root cause to record MTTA and MTTR.
          </p>
        </div>
      </section>
    </div>
  );
}
