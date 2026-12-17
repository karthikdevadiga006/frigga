import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useResponder } from '../context/ResponderContext.jsx';
import { WebhookPlayground } from './WebhookPlayground.jsx';

export function Layout({ children }) {
  const { actor, setActor, responders } = useResponder();
  const [playgroundOpen, setPlaygroundOpen] = useState(false);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            <span className="pulse-dot" />
          </div>
          <div>
            <strong className="brand">VIGIL</strong>
            <span className="brand-sub">Incident Command</span>
          </div>
        </div>

        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/console">Console</NavLink>
          <NavLink to="/services">Services</NavLink>
          <NavLink to="/status">Status</NavLink>
        </nav>

        <div className="sidebar-footer">
          <label className="field">
            <span className="field-label">Active Responder</span>
            <select value={actor} onChange={(e) => setActor(e.target.value)}>
              {responders.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="btn-accent"
            onClick={() => setPlaygroundOpen(true)}
          >
            Webhook Playground
          </button>
        </div>
      </aside>

      <main className="main-content">{children}</main>

      {playgroundOpen && <WebhookPlayground onClose={() => setPlaygroundOpen(false)} />}
    </div>
  );
}
