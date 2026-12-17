import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { EventLog } from '../src/models/EventLog.js';
import { Incident } from '../src/models/Incident.js';
import { NotificationLog } from '../src/models/NotificationLog.js';
import { Service } from '../src/models/Service.js';
import { processEscalations } from '../src/services/escalationService.js';
import { pollServices } from '../src/services/healthPoller.js';
import { clearTestDB, setupTestDB, teardownTestDB } from './setup.js';

const baseEscalationPolicy = {
  escalateAfterSeconds: 30,
  levels: [
    { level: 1, responderName: 'Alice L1', role: 'Primary On-Call', contact: 'alice@vigil.dev' },
    { level: 2, responderName: 'Bob L2', role: 'Secondary On-Call', contact: 'bob@vigil.dev' },
    { level: 3, responderName: 'Carol L3', role: 'Engineering Lead', contact: 'carol@vigil.dev' },
  ],
};

async function createTestService(overrides = {}) {
  return Service.create({
    name: 'Payments API',
    slug: 'payments-api',
    description: 'Core payment service',
    healthCheck: {
      enabled: false,
      url: null,
      timeoutMs: 2000,
      latencyThresholdMs: 1000,
      failureThreshold: 2,
    },
    escalationPolicy: baseEscalationPolicy,
    ...overrides,
  });
}

describe('Vigil API & Business Logic', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('1. validates service creation (missing L1, duplicate slug, non-http URL)', async () => {
    const missingL1 = await request(app)
      .post('/api/v1/services')
      .send({
        name: 'Auth API',
        slug: 'auth-api',
        escalationPolicy: {
          escalateAfterSeconds: 30,
          levels: [{ level: 2, responderName: 'Bob', role: 'L2', contact: 'bob@vigil.dev' }],
        },
      });
    expect(missingL1.status).toBe(400);
    expect(missingL1.body.error.code).toBe('VALIDATION_ERROR');

    const badUrl = await request(app)
      .post('/api/v1/services')
      .send({
        name: 'Auth API',
        slug: 'auth-api',
        healthCheck: { enabled: true, url: 'ftp://example.com/health' },
        escalationPolicy: baseEscalationPolicy,
      });
    expect(badUrl.status).toBe(400);
    expect(badUrl.body.error.code).toBe('VALIDATION_ERROR');

    const created = await request(app)
      .post('/api/v1/services')
      .send({
        name: 'Auth API',
        slug: 'auth-api',
        escalationPolicy: baseEscalationPolicy,
      });
    expect(created.status).toBe(201);

    const duplicate = await request(app)
      .post('/api/v1/services')
      .send({
        name: 'Auth API Copy',
        slug: 'auth-api',
        escalationPolicy: baseEscalationPolicy,
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE_RESOURCE');
  });

  it('2. rejects missing or wrong x-api-key with 401', async () => {
    await createTestService();

    const missingKey = await request(app).post('/api/v1/webhooks/alerts').send({
      serviceSlug: 'payments-api',
      title: 'DB down',
      severity: 'CRIT',
    });
    expect(missingKey.status).toBe(401);
    expect(missingKey.body.error.code).toBe('UNAUTHORIZED');

    const wrongKey = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', 'wrong-key')
      .send({
        serviceSlug: 'payments-api',
        title: 'DB down',
        severity: 'CRIT',
      });
    expect(wrongKey.status).toBe(401);
    expect(wrongKey.body.error.code).toBe('UNAUTHORIZED');
  });

  it('3. ingests CRIT alert, assigns L1, and creates 4 NotificationLog rows', async () => {
    const service = await createTestService();

    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Database connection pool(0) exhausted',
        severity: 'CRIT',
        category: 'RESOURCE',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.incident.assignedTo).toBe('Alice L1');
    expect(res.body.data.incident.currentEscalationLevel).toBe(1);

    const logs = await NotificationLog.find({ incidentId: res.body.data.incident._id });
    expect(logs).toHaveLength(4);
    expect(logs.map((l) => l.channel).sort()).toEqual(['EMAIL', 'SLACK', 'VOICE', 'WHATSAPP']);
  });

  it('4. ingests WARN alert with 2 NotificationLog rows and never escalates', async () => {
    const service = await createTestService();

    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'TLS certificate expiring in 7 days',
        severity: 'WARN',
        category: 'SECURITY',
      });

    expect(res.status).toBe(201);
    const incidentId = res.body.data.incident._id;

    const logs = await NotificationLog.find({ incidentId });
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.channel).sort()).toEqual(['EMAIL', 'SLACK']);

    await Incident.updateOne(
      { _id: incidentId },
      { $set: { lastEscalatedAt: new Date(Date.now() - 120000) } }
    );
    const escResult = await processEscalations(new Date());
    expect(escResult.escalated).toBe(0);

    const unchanged = await Incident.findById(incidentId);
    expect(unchanged.currentEscalationLevel).toBe(1);
  });

  it('5. deduplicates identical alerts (201, 200, 200) with alertCount 3', async () => {
    const service = await createTestService();
    const payload = {
      serviceSlug: 'payments-api',
      title: 'Redis timeout',
      severity: 'CRIT',
      category: 'LATENCY',
    };

    const r1 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);
    const r2 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);
    const r3 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r3.body.data.incident.alertCount).toBe(3);

    const count = await Incident.countDocuments({ serviceId: service._id });
    expect(count).toBe(1);
  });

  it('6. handles 5 concurrent identical webhooks with exactly one open incident', async () => {
    const service = await createTestService();
    const payload = {
      serviceSlug: 'payments-api',
      title: 'Concurrent storm',
      severity: 'CRIT',
      category: 'AVAILABILITY',
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app).post('/api/v1/webhooks/alerts').set('x-api-key', service.apiKey).send(payload)
      )
    );

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 200, 200, 201]);

    const incidents = await Incident.find({ serviceId: service._id, isOpen: true });
    expect(incidents).toHaveLength(1);
    expect(incidents[0].alertCount).toBe(5);
  });

  it('7. isolates INFO alerts to EventLog with 202 and zero incidents or notifications', async () => {
    const service = await createTestService();

    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Deployed v2.4.1',
        severity: 'INFO',
        category: 'RESOURCE',
      });

    expect(res.status).toBe(202);
    expect(await EventLog.countDocuments()).toBe(1);
    expect(await Incident.countDocuments()).toBe(0);
    expect(await NotificationLog.countDocuments()).toBe(0);
  });

  it('8. escalates TRIGGERED CRIT incident from L1 to L2 when overdue', async () => {
    const service = await createTestService();
    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Gateway 502',
        severity: 'CRIT',
      });

    const incidentId = res.body.data.incident._id;
    await Incident.updateOne(
      { _id: incidentId },
      { $set: { lastEscalatedAt: new Date(Date.now() - 45000) } }
    );

    const esc = await processEscalations(new Date());
    expect(esc.escalated).toBe(1);

    const updated = await Incident.findById(incidentId);
    expect(updated.currentEscalationLevel).toBe(2);
    expect(updated.assignedTo).toBe('Bob L2');

    const l2Logs = await NotificationLog.find({ incidentId, escalationLevel: 2 });
    expect(l2Logs).toHaveLength(4);
  });

  it('9. marks escalationExhausted at L3 and stops further notifications', async () => {
    const service = await createTestService();
    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Unanswered outage',
        severity: 'CRIT',
      });

    const incidentId = res.body.data.incident._id;
    await Incident.updateOne(
      { _id: incidentId },
      {
        $set: {
          currentEscalationLevel: 3,
          assignedTo: 'Carol L3',
          lastEscalatedAt: new Date(Date.now() - 45000),
        },
      }
    );

    const esc = await processEscalations(new Date());
    expect(esc.exhausted).toBe(1);
    expect(esc.escalated).toBe(0);

    const updated = await Incident.findById(incidentId);
    expect(updated.escalationExhausted).toBe(true);

    const totalLogs = await NotificationLog.countDocuments({ incidentId });
    expect(totalLogs).toBe(4);
  });

  it('10. stops escalation after acknowledge and records mttaSeconds', async () => {
    const service = await createTestService();
    const created = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Queue backed up',
        severity: 'CRIT',
      });

    const incidentId = created.body.data.incident._id;
    const ack = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/acknowledge`)
      .send({ actor: 'Alice L1' });

    expect(ack.status).toBe(200);
    expect(ack.body.data.status).toBe('ACKNOWLEDGED');
    expect(typeof ack.body.data.mttaSeconds).toBe('number');

    await Incident.updateOne(
      { _id: incidentId },
      { $set: { lastEscalatedAt: new Date(Date.now() - 120000) } }
    );
    const esc = await processEscalations(new Date());
    expect(esc.escalated).toBe(0);

    const after = await Incident.findById(incidentId);
    expect(after.currentEscalationLevel).toBe(1);
  });

  it('11. conditional update leaves acknowledged incident unchanged on escalation race', async () => {
    const service = await createTestService();
    const created = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Race condition test',
        severity: 'CRIT',
      });

    const incidentId = created.body.data.incident._id;
    await Incident.updateOne(
      { _id: incidentId },
      { $set: { lastEscalatedAt: new Date(Date.now() - 60000) } }
    );

    const [ackRes, escRes] = await Promise.all([
      request(app).patch(`/api/v1/incidents/${incidentId}/acknowledge`).send({ actor: 'Alice L1' }),
      processEscalations(new Date()),
    ]);

    expect(ackRes.status).toBe(200);
    const finalDoc = await Incident.findById(incidentId);
    expect(finalDoc.status).toBe('ACKNOWLEDGED');
    expect(escRes.skipped).toBe(false);
  });

  it('12. handles recovery signals for TRIGGERED, ACKNOWLEDGED, and no active incident', async () => {
    const service = await createTestService();

    const noActive = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'API Down',
        severity: 'CRIT',
        fingerprint: 'api-down',
        isRecovery: true,
      });
    expect(noActive.status).toBe(200);
    expect(noActive.body.data.action).toBe('NO_ACTIVE_INCIDENT');

    await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'API Down',
        severity: 'CRIT',
        fingerprint: 'api-down',
      });

    const autoResolved = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'API Down',
        severity: 'CRIT',
        fingerprint: 'api-down',
        isRecovery: true,
      });
    expect(autoResolved.status).toBe(200);
    expect(autoResolved.body.data.action).toBe('AUTO_RESOLVED');
    expect(autoResolved.body.data.incident.status).toBe('RESOLVED');
    expect(autoResolved.body.data.incident.isOpen).toBe(false);

    const createdAck = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Worker Down',
        severity: 'CRIT',
        fingerprint: 'worker-down',
      });
    await request(app)
      .patch(`/api/v1/incidents/${createdAck.body.data.incident._id}/acknowledge`)
      .send({ actor: 'Alice L1' });

    const noted = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Worker Down',
        severity: 'CRIT',
        fingerprint: 'worker-down',
        isRecovery: true,
      });
    expect(noted.status).toBe(200);
    expect(noted.body.data.action).toBe('RECOVERY_NOTED');
    expect(noted.body.data.incident.status).toBe('ACKNOWLEDGED');
  });

  it('13. enforces state machine and requires rootCause on manual resolve', async () => {
    const service = await createTestService();
    const created = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Disk full',
        severity: 'CRIT',
      });
    const incidentId = created.body.data.incident._id;

    const missingRootCause = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/resolve`)
      .send({ actor: 'Alice L1', rootCause: '' });
    expect(missingRootCause.status).toBe(400);
    expect(missingRootCause.body.error.code).toBe('VALIDATION_ERROR');

    const resolved = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/resolve`)
      .send({ actor: 'Alice L1', rootCause: 'Rotated logs and freed 40GB' });
    expect(resolved.status).toBe(200);

    const ackResolved = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/acknowledge`)
      .send({ actor: 'Alice L1' });
    expect(ackResolved.status).toBe(409);
    expect(ackResolved.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('14. returns standard error shape for bad ObjectId and unknown id', async () => {
    const badId = await request(app).get('/api/v1/incidents/not-an-object-id');
    expect(badId.status).toBe(400);
    expect(badId.body.success).toBe(false);
    expect(badId.body.error.code).toBe('VALIDATION_ERROR');

    const unknownId = await request(app).get('/api/v1/incidents/507f1f77bcf86cd799439011');
    expect(unknownId.status).toBe(404);
    expect(unknownId.body.success).toBe(false);
    expect(unknownId.body.error.code).toBe('NOT_FOUND');
  });

  it('15. computes accurate MTTA, MTTR, and suppressed alert metrics', async () => {
    const service = await createTestService();
    const base = new Date('2026-12-01T10:00:00Z');

    await Incident.create([
      {
        incidentKey: 'INC-2001',
        serviceId: service._id,
        title: 'Outage 1',
        severity: 'CRIT',
        category: 'AVAILABILITY',
        source: 'WEBHOOK',
        fingerprint: 'fp-1',
        status: 'RESOLVED',
        isOpen: false,
        alertCount: 4,
        assignedTo: 'Alice L1',
        triggeredAt: base,
        acknowledgedAt: new Date(base.getTime() + 10000),
        resolvedAt: new Date(base.getTime() + 50000),
        mttaSeconds: 10,
        mttrSeconds: 50,
      },
      {
        incidentKey: 'INC-2002',
        serviceId: service._id,
        title: 'Outage 2',
        severity: 'WARN',
        category: 'LATENCY',
        source: 'WEBHOOK',
        fingerprint: 'fp-2',
        status: 'TRIGGERED',
        isOpen: true,
        alertCount: 2,
        assignedTo: 'Alice L1',
        triggeredAt: base,
      },
    ]);

    const res = await request(app).get('/api/v1/incidents/metrics');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      openCritCount: 0,
      openWarnCount: 1,
      suppressedAlerts: 4,
      avgMttaSeconds: 10,
      avgMttrSeconds: 50,
    });
  });

  it('16. health poller raises CRIT on 2 failures, WARN on slow response, and recovers on 2 successes', async () => {
    await createTestService({
      healthCheck: {
        enabled: true,
        url: 'http://localhost:4001/health',
        timeoutMs: 2000,
        latencyThresholdMs: 1000,
        failureThreshold: 2,
      },
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch');

    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await pollServices();
    expect(await Incident.countDocuments()).toBe(0);

    await pollServices();
    const downIncident = await Incident.findOne({ fingerprint: 'payments-api:health-down' });
    expect(downIncident).not.toBeNull();
    expect(downIncident.severity).toBe('CRIT');
    expect(downIncident.isOpen).toBe(true);

    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await pollServices();
    expect((await Incident.findById(downIncident._id)).isOpen).toBe(true);

    await pollServices();
    const recovered = await Incident.findById(downIncident._id);
    expect(recovered.status).toBe('RESOLVED');
    expect(recovered.isOpen).toBe(false);

    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValueOnce(1000).mockReturnValueOnce(2500);
    fetchMock.mockResolvedValue({ ok: true, status: 200 });

    await pollServices();
    const slowIncident = await Incident.findOne({ fingerprint: 'payments-api:high-latency' });
    expect(slowIncident).not.toBeNull();
    expect(slowIncident.severity).toBe('WARN');
    expect(slowIncident.isOpen).toBe(true);
  });

  it('17. flapping detection: resolving two incidents with same fingerprint within 30 minutes sets isFlapping on third alert', async () => {
    const service = await createTestService();
    const payload = {
      serviceSlug: 'payments-api',
      title: 'Flapping service',
      severity: 'CRIT',
      category: 'AVAILABILITY',
      fingerprint: 'flapping-test',
    };

    // Create first incident
    const r1 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);
    expect(r1.status).toBe(201);
    const incident1Id = r1.body.data.incident._id;

    // Resolve first incident
    await request(app)
      .patch(`/api/v1/incidents/${incident1Id}/resolve`)
      .send({ actor: 'Alice L1', rootCause: 'Fixed temporarily' });

    // Create second incident with same fingerprint
    const r2 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);
    expect(r2.status).toBe(201);
    const incident2Id = r2.body.data.incident._id;

    // Resolve second incident
    await request(app)
      .patch(`/api/v1/incidents/${incident2Id}/resolve`)
      .send({ actor: 'Alice L1', rootCause: 'Fixed again' });

    // Third alert with same fingerprint should have isFlapping: true
    const r3 = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send(payload);
    expect(r3.status).toBe(201);
    expect(r3.body.data.incident.isFlapping).toBe(true);
    expect(r3.body.data.incident.alertCount).toBe(1); // new incident, count starts at 1
  });

  it('18. regex-escaped search: GET /api/v1/incidents?search=pool returns 200 without regex error', async () => {
    const service = await createTestService();
    
    // Create an incident with "pool" in the title
    await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-api-key', service.apiKey)
      .send({
        serviceSlug: 'payments-api',
        title: 'Database connection pool(0) exhausted',
        severity: 'CRIT',
        category: 'RESOURCE',
      });

    // Search with regex special character - should be escaped and not throw
    const res = await request(app).get('/api/v1/incidents?search=pool(');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].title).toContain('pool');
  });
});
