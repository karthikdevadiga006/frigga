import { connectDB, disconnectDB } from './config/db.js';
import { Counter } from './models/Counter.js';
import { EventLog } from './models/EventLog.js';
import { Incident } from './models/Incident.js';
import { NotificationLog } from './models/NotificationLog.js';
import { Service } from './models/Service.js';

const DEFAULT_LEVELS = [
  { level: 1, responderName: 'Aarav Sharma', role: 'Primary On-Call', contact: 'aarav@vigil.dev' },
  { level: 2, responderName: 'Diya Nair', role: 'Secondary On-Call', contact: 'diya@vigil.dev' },
  { level: 3, responderName: 'Rohan Verma', role: 'Engineering Lead', contact: 'rohan@vigil.dev' },
];

async function seed() {
  await connectDB();

  await Promise.all([
    Service.deleteMany({}),
    Incident.deleteMany({}),
    NotificationLog.deleteMany({}),
    EventLog.deleteMany({}),
    Counter.deleteMany({}),
  ]);

  const services = await Service.create([
    {
      name: 'Payments API',
      slug: 'payments-api',
      description: 'Checkout and card processing service monitored via health poller',
      healthCheck: {
        enabled: true,
        url: 'http://localhost:4001/health',
        timeoutMs: 2000,
        latencyThresholdMs: 1000,
        failureThreshold: 2,
      },
      escalationPolicy: {
        escalateAfterSeconds: 30,
        levels: DEFAULT_LEVELS,
      },
    },
    {
      name: 'Auth Service',
      slug: 'auth-service',
      description: 'Session and token issuance service (webhook ingestion)',
      healthCheck: {
        enabled: false,
        url: null,
      },
      escalationPolicy: {
        escalateAfterSeconds: 30,
        levels: DEFAULT_LEVELS,
      },
    },
    {
      name: 'Order Pipeline',
      slug: 'order-pipeline',
      description: 'Async order fulfillment worker (webhook ingestion)',
      healthCheck: {
        enabled: false,
        url: null,
      },
      escalationPolicy: {
        escalateAfterSeconds: 45,
        levels: DEFAULT_LEVELS,
      },
    },
  ]);

  const [payments, auth, orders] = services;
  const now = Date.now();

  const inc1Key = await Counter.nextIncidentKey();
  const inc2Key = await Counter.nextIncidentKey();

  await Incident.create([
    {
      incidentKey: inc1Key,
      serviceId: payments._id,
      title: 'Upstream card processor timeout',
      description: 'Gateway requests timing out above 2s',
      severity: 'CRIT',
      category: 'LATENCY',
      source: 'WEBHOOK',
      fingerprint: 'payments-api:latency:upstream-card-processor-timeout',
      status: 'RESOLVED',
      isOpen: false,
      alertCount: 4,
      assignedTo: 'Aarav Sharma',
      currentEscalationLevel: 1,
      triggeredAt: new Date(now - 3600 * 1000),
      acknowledgedAt: new Date(now - 3580 * 1000),
      resolvedAt: new Date(now - 3300 * 1000),
      lastSeenAt: new Date(now - 3500 * 1000),
      lastEscalatedAt: new Date(now - 3600 * 1000),
      mttaSeconds: 20,
      mttrSeconds: 300,
      rootCause: 'Processor region failover cleared elevated latency',
      timeline: [
        {
          type: 'TRIGGERED',
          message: 'Incident opened (CRIT) and assigned to Aarav Sharma',
          actor: 'webhook',
          timestamp: new Date(now - 3600 * 1000),
        },
        {
          type: 'ACKNOWLEDGED',
          message: 'Acknowledged by Aarav Sharma (MTTA: 20s)',
          actor: 'Aarav Sharma',
          timestamp: new Date(now - 3580 * 1000),
        },
        {
          type: 'RESOLVED',
          message: 'Resolved by Aarav Sharma (MTTR: 300s)',
          actor: 'Aarav Sharma',
          timestamp: new Date(now - 3300 * 1000),
        },
      ],
    },
    {
      incidentKey: inc2Key,
      serviceId: auth._id,
      title: 'Redis session cache memory above 85%',
      severity: 'WARN',
      category: 'RESOURCE',
      source: 'WEBHOOK',
      fingerprint: 'auth-service:resource:redis-session-cache-memory',
      status: 'RESOLVED',
      isOpen: false,
      alertCount: 2,
      assignedTo: 'Aarav Sharma',
      currentEscalationLevel: 1,
      triggeredAt: new Date(now - 7200 * 1000),
      acknowledgedAt: new Date(now - 7150 * 1000),
      resolvedAt: new Date(now - 6900 * 1000),
      lastSeenAt: new Date(now - 7000 * 1000),
      lastEscalatedAt: new Date(now - 7200 * 1000),
      mttaSeconds: 50,
      mttrSeconds: 300,
      rootCause: 'Purged stale anonymous sessions and tightened TTL',
      timeline: [
        {
          type: 'TRIGGERED',
          message: 'Incident opened (WARN) and assigned to Aarav Sharma',
          actor: 'webhook',
          timestamp: new Date(now - 7200 * 1000),
        },
        {
          type: 'RESOLVED',
          message: 'Resolved by Aarav Sharma (MTTR: 300s)',
          actor: 'Aarav Sharma',
          timestamp: new Date(now - 6900 * 1000),
        },
      ],
    },
  ]);

  await EventLog.create({
    serviceId: orders._id,
    title: 'Deployed order-pipeline v1.8.2 to production',
    category: 'RESOURCE',
    metadata: { version: '1.8.2', commit: 'a4f9c21' },
    createdAt: new Date(now - 1800 * 1000),
  });

  console.log('Seeded 3 services, 2 resolved incidents, and 1 INFO event');
  for (const svc of services) {
    console.log(`- ${svc.name} (${svc.slug}) | apiKey: ${svc.apiKey}`);
  }

  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
