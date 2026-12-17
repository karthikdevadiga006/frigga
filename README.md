# Vigil: Incident Management & Alert Response Platform

Vigil is a full-stack MERN incident management platform that ingests alerts from a built-in health poller and external webhooks, deduplicates alert storms into a single incident, dispatches severity-based notifications, escalates unacknowledged critical incidents automatically, and tracks MTTA and MTTR across the incident lifecycle.

## 1. Problem & Solution

Small engineering teams often deal with alert fatigue (dozens of duplicate notifications for a single failure), missed pages when an on-call responder does not acknowledge in time, and scattered incident history across chat threads.

Vigil solves this by:
- Collapsing duplicate alerts into one open incident using a MongoDB unique partial index and atomic counters.
- Escalating unacknowledged `CRIT` incidents through L1 -> L2 -> L3 responders on a configurable timer.
- Auto-resolving `TRIGGERED` incidents on recovery signals while preserving `ACKNOWLEDGED` incidents for human closure with a required root cause.
- Recording every state transition, note, and notification dispatch in one place with MTTA and MTTR metrics.

## 2. Features & Functionality

- **Service Registry & Escalation Policies:** Register services with per-service API keys, health check thresholds, and L1-L3 escalation chains.
- **Webhook Ingestion & Deduplication:** Zod-validated webhook endpoint (`POST /api/v1/webhooks/alerts`) with `x-api-key` auth, rate limiting, and race-safe fingerprint deduplication.
- **Health Poller:** Polls registered service health URLs every 10s, distinguishes outages (`CRIT`) from high latency (`WARN`), and sends recovery signals after consecutive healthy checks.
- **Escalation Engine:** Checks overdue `TRIGGERED` `CRIT` incidents every 5s and uses conditional atomic updates to prevent race conditions with acknowledgements.
- **Incident Console & War Room:** Live-polled console with KPI cards, filters, responder selector, acknowledgement, root-cause resolution, timeline notes, and dispatch logs.
- **INFO Activity Feed:** Isolates informational events (such as deployments) into `EventLog` without creating incidents or paging responders.
- **Webhook Playground & Chaos Demo Target:** Built-in drawer and `demo-target` service (`HEALTHY`, `SLOW`, `DOWN`) for repeatable local testing.

## 3. Technologies Used

| Layer | Technology |
| :--- | :--- |
| Runtime | Node.js 20+ |
| Backend | Express 5, Zod, Helmet, Morgan, `express-rate-limit` |
| Database | MongoDB + Mongoose |
| Frontend | React 19, Vite, React Router |
| Testing | Vitest, Supertest, `mongodb-memory-server` |
| Linting | ESLint |

## 4. Application Architecture

```text
Demo Target (:4001)  <--GET /health--  Health Poller (10s)  --+
curl / Playground    --POST webhook--> REST API (Express)     |
                                            |                 v
React + Vite (:5173) --JSON REST--> Routes -> Zod -> Controllers -> Services -> MongoDB
                                                      ^
                     Escalation Engine (5s) ----------+  Optional: Discord webhook
```

- **Routes & Middleware:** `validate`, `apiKeyAuth`, `webhookRateLimiter`, `notFound`, `errorHandler`
- **Controllers:** Thin request/response mapping with no business logic
- **Services:** `alertService`, `incidentService`, `escalationService`, `dispatchService`, `healthPoller`
- **Models:** `Service`, `Incident`, `NotificationLog`, `EventLog`, `Counter`

## 5. Setup & Installation

### Prerequisites
- Node.js 20+
- MongoDB 6+ (local instance or Atlas URI)
- npm

### Environment Variables

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` (optional if using defaults):

```env
# server/.env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/vigil
CLIENT_ORIGIN=http://localhost:5173
POLL_INTERVAL_MS=10000
ESCALATION_TICK_MS=5000
DISCORD_WEBHOOK_URL=
```

### Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
cd ../demo-target && npm install
```

## 6. Running the Application

1. Seed initial services and sample incidents:
   ```bash
   cd server
   npm run seed
   ```
2. Start the backend server (`http://localhost:5000`):
   ```bash
   cd server
   npm run dev
   ```
3. Start the demo target (`http://localhost:4001`):
   ```bash
   cd demo-target
   npm start
   ```
4. Start the React frontend (`http://localhost:5173`):
   ```bash
   cd client
   npm run dev
   ```

### Running Tests & Lint

```bash
cd server
npm test
npm run lint
```

## 7. Screenshots / Demonstration

**Video Walkthrough (90s):** [Watch Demonstration Video](https://drive.google.com/file/d/1n6fD1OZLyE-3nk_p9ukFje9YH9FcE29v/view?usp=sharing)

### Overview (Landing Page)
![Vigil Overview](screenshots/Screenshot%202026-12-17%20101948.png)

### Incident Console & INFO Activity Feed
![Incident Console](screenshots/Screenshot%202026-12-17%20102014.png)

### Services, Policies & Chaos Controls
![Services and Chaos Controls](screenshots/Screenshot%202026-12-17%20102142.png)

### Public System Status
![System Status](screenshots/Screenshot%202026-12-17%20102202.png)

### Webhook Playground Drawer
![Webhook Playground](screenshots/Screenshot%202026-12-17%20102220.png)

## 8. AI Development Experience (Code0)

I used the **Code0** VS Code extension (`frigga.code0`) directly inside the repository while reviewing, testing, and hardening Vigil. Code0 was most effective when given specific, scoped files (such as `alertService.js` and `Incident.js` together) and asked to trace concurrency paths or edge cases.

- **Strengths observed:** Accurate line-by-line tracing across Mongoose schemas and service functions, and strong identification of subtle race conditions (such as `11000` duplicate-key collisions vs. concurrent recovery signals).
- **Limitations & verification:** AI explanations and generated code still required independent verification by running the Vitest integration suite (`npm test`), ESLint (`npm run lint`), and live checks against MongoDB Atlas.

## 9. Specific Code0 Tasks

### Task 1: Concurrency & `11000` Duplicate-Key Retry Analysis (`alertService.js` & `Incident.js`)
- **What I asked Code0:** Trace how `alertService.js` and the partial unique index in `Incident.js` prevent duplicate incidents under concurrent webhooks, and identify edge cases in the `11000` catch path.
- **What it produced:** Mapped the fast-path `tryDeduplicate` (`findOneAndUpdate` with `$inc: { alertCount: 1 }`) and the partial unique index `{ serviceId: 1, fingerprint: 1 }` (`isOpen: true`), and flagged two edge cases: (1) a `11000` error could originate from `incidentKey` rather than the fingerprint index, and (2) if a concurrent recovery resolves the winning incident between `11000` and `tryDeduplicate()`, `tryDeduplicate()` returns `null` and re-throws instead of retrying creation.
- **What I independently verified:** Inspected `Incident.js` index definitions and ran `cd server && npm test` (Tests #5 and #6, confirming 5 concurrent identical webhooks produce 1 open incident with `alertCount: 5`).
- **Outcome:** Confirmed the deduplication and single-dispatch guarantees hold under `Promise.all` concurrency and documented the `11000` edge cases.

### Task 2: Adding Flapping & Regex-Search Integration Tests (`server/tests/vigil.test.js`)
- **What I asked Code0:** Add two Vitest + Supertest integration tests to `server/tests/vigil.test.js` covering flapping detection (`isFlapping: true` after 2 resolved incidents within 30 minutes) and regex-escaped search (`GET /api/v1/incidents?search=pool(` returning `200`).
- **What it produced:** Generated Tests #17 and #18 following the existing `mongodb-memory-server` and Supertest setup.
- **What I independently verified & fixed:** Ran `cd server && npm test`. Test #17 passed immediately, while Test #18 initially failed (`expected [] to have a length of 1`) because Code0 seeded `'Database connection pool exhausted'` (without `(`) and queried `?search=pool(`. Because `escapeRegex` properly escaped `(`, MongoDB looked for literal `pool(`. I updated the test fixture title to `'Database connection pool(0) exhausted'` and re-ran `npm test` — all `18/18` tests passed.
- **Outcome:** Expanded automated test coverage from 16 to 18 passing integration tests while catching and fixing an AI-generated test assertion mismatch.

*(Note: Further Code0 tasks were paused after reaching the extension's token quota.)*

## Known Limitations

- **Single-node scheduling:** The health poller and escalation worker run on in-process `setInterval` timers. Running multiple server instances would duplicate polls and escalations without a distributed lock or job queue.
- **Simulated notification channels:** `VOICE`, `WHATSAPP`, `SLACK`, and `EMAIL` are recorded in `NotificationLog` as `SIMULATED_SENT`; only the optional `DISCORD_WEBHOOK_URL` performs an external HTTP request.
- **Responder selector without auth:** Responder identity is chosen from a UI selector rather than authenticated user sessions, and per-service webhook API keys are stored in plaintext in MongoDB.
- **Polling UI:** The frontend polls the REST API every 5 seconds instead of using WebSockets.
- **Health URL SSRF scope:** Service health check URLs validate `http`/`https` protocol only and do not block private/loopback IP ranges (necessary for the local `demo-target`).
