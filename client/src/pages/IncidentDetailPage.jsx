import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useResponder } from '../context/ResponderContext.jsx';
import { usePolling } from '../hooks/usePolling.js';

export function IncidentDetailPage() {
  const { id } = useParams();
  const { actor } = useResponder();
  const [noteText, setNoteText] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [showResolve, setShowResolve] = useState(false);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const { data, loading, error, refresh } = usePolling(
    (signal) => api.getIncidentById(id, signal),
    5000,
    [id]
  );

  if (loading && !data) return <p>Loading incident...</p>;
  if (error) return <p className="msg-err">{error}</p>;
  if (!data?.incident) return <p>Incident not found.</p>;

  const { incident, notifications } = data;
  const levels = incident.serviceId?.escalationPolicy?.levels || [];

  async function handleAcknowledge() {
    setBusy(true);
    setActionError('');
    try {
      await api.acknowledgeIncident(id, actor);
      await refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve(e) {
    e.preventDefault();
    if (!rootCause.trim()) {
      setActionError('Root cause is required to resolve an incident');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await api.resolveIncident(id, actor, rootCause.trim());
      setShowResolve(false);
      setRootCause('');
      await refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    setActionError('');
    try {
      await api.addNote(id, actor, noteText.trim());
      setNoteText('');
      await refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="breadcrumb">
        <Link to="/console">Back to Console</Link>
      </div>

      <header className="detail-header">
        <div>
          <h1>
            {incident.incidentKey}: {incident.title}
          </h1>
          <p className="muted">
            Service: {incident.serviceId?.name} | Category: {incident.category} | Alerts:{' '}
            {incident.alertCount} | Assigned: {incident.assignedTo}
          </p>
        </div>

        <div className="actions">
          <span className={`badge badge-${incident.severity.toLowerCase()}`}>{incident.severity}</span>
          <span className={`badge badge-${incident.status.toLowerCase()}`}>{incident.status}</span>
          {incident.status === 'TRIGGERED' && (
            <button type="button" disabled={busy} onClick={handleAcknowledge}>
              Acknowledge as {actor}
            </button>
          )}
          {incident.status !== 'RESOLVED' && (
            <button type="button" disabled={busy} onClick={() => setShowResolve((v) => !v)}>
              Resolve
            </button>
          )}
        </div>
      </header>

      {actionError && <p className="msg-err">{actionError}</p>}

      {showResolve && incident.status !== 'RESOLVED' && (
        <form className="panel resolve-form" onSubmit={handleResolve}>
          <h3>Resolve Incident</h3>
          <label className="field">
            <span>Root Cause</span>
            <textarea
              rows={3}
              required
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="Describe what caused the incident and how it was fixed..."
            />
          </label>
          <div className="actions">
            <button type="submit" disabled={busy}>
              Confirm Resolve
            </button>
            <button type="button" onClick={() => setShowResolve(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="panel">
        <h2>Escalation Chain</h2>
        <div className="stepper">
          {levels.map((lvl) => {
            const isCurrent = incident.currentEscalationLevel === lvl.level;
            return (
              <div key={lvl.level} className={`step ${isCurrent ? 'step-active' : ''}`}>
                <strong>L{lvl.level}</strong>: {lvl.responderName} ({lvl.role})
              </div>
            );
          })}
        </div>
        {incident.escalationExhausted && <p className="muted">Escalation chain exhausted.</p>}
        {incident.mttaSeconds !== null && <p>MTTA: {incident.mttaSeconds}s</p>}
        {incident.mttrSeconds !== null && <p>MTTR: {incident.mttrSeconds}s</p>}
        {incident.rootCause && <p>Root Cause: {incident.rootCause}</p>}
      </section>

      <section className="console-split">
        <div className="panel">
          <h2>War Room Timeline</h2>
          <form className="note-form" onSubmit={handleAddNote}>
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={`Add a note as ${actor}...`}
            />
            <button type="submit" disabled={busy || !noteText.trim()}>
              Post Note
            </button>
          </form>

          <ul className="timeline-list">
            {[...incident.timeline].reverse().map((entry, idx) => (
              <li key={`${entry.timestamp}-${idx}`}>
                <span className="badge">{entry.type}</span> <strong>{entry.actor}</strong>:{' '}
                {entry.message}
                <div className="muted">{new Date(entry.timestamp).toLocaleString()}</div>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Notification Dispatch Log</h2>
          {notifications.length === 0 ? (
            <p>No notifications recorded.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Channel</th>
                  <th>Recipient</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n._id}>
                    <td>L{n.escalationLevel}</td>
                    <td>{n.channel}</td>
                    <td>{n.recipient}</td>
                    <td>{n.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
