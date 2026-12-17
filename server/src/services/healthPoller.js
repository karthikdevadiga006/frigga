import { Service } from '../models/Service.js';
import { ingestAlert } from './alertService.js';

let isRunning = false;
let timer = null;

async function checkSingleService(service) {
  const now = new Date();
  const { url, timeoutMs, latencyThresholdMs, failureThreshold } = service.healthCheck;
  const startedAt = Date.now();

  let ok = false;
  let elapsedMs = 0;

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    });
    elapsedMs = Date.now() - startedAt;
    ok = response.ok;
  } catch {
    elapsedMs = Date.now() - startedAt;
    ok = false;
  }

  service.healthCheck.lastCheckedAt = now;

  if (!ok) {
    service.healthCheck.consecutiveFailures += 1;
    service.healthCheck.consecutiveSuccesses = 0;

    if (
      service.healthCheck.consecutiveFailures >= failureThreshold &&
      service.healthCheck.lastStatus !== 'DOWN'
    ) {
      service.healthCheck.lastStatus = 'DOWN';
      await service.save();

      await ingestAlert({
        service,
        source: 'HEALTH_POLLER',
        payload: {
          serviceSlug: service.slug,
          title: `${service.name} health check failing`,
          severity: 'CRIT',
          category: 'AVAILABILITY',
          fingerprint: `${service.slug}:health-down`,
        },
      });
      return;
    }

    await service.save();
    return;
  }

  if (elapsedMs > latencyThresholdMs) {
    service.healthCheck.consecutiveFailures = 0;
    service.healthCheck.consecutiveSuccesses = 0;

    if (service.healthCheck.lastStatus !== 'DEGRADED') {
      service.healthCheck.lastStatus = 'DEGRADED';
      await service.save();

      await ingestAlert({
        service,
        source: 'HEALTH_POLLER',
        payload: {
          serviceSlug: service.slug,
          title: `${service.name} high latency (${elapsedMs}ms)`,
          severity: 'WARN',
          category: 'LATENCY',
          fingerprint: `${service.slug}:high-latency`,
        },
      });
      return;
    }

    await service.save();
    return;
  }

  service.healthCheck.consecutiveFailures = 0;
  service.healthCheck.consecutiveSuccesses += 1;

  const previousStatus = service.healthCheck.lastStatus;
  if (previousStatus !== 'HEALTHY' && service.healthCheck.consecutiveSuccesses >= 2) {
    service.healthCheck.lastStatus = 'HEALTHY';
    await service.save();

    const fingerprint =
      previousStatus === 'DOWN' ? `${service.slug}:health-down` : `${service.slug}:high-latency`;

    await ingestAlert({
      service,
      source: 'HEALTH_POLLER',
      payload: {
        serviceSlug: service.slug,
        title: `${service.name} health recovered`,
        severity: previousStatus === 'DOWN' ? 'CRIT' : 'WARN',
        category: previousStatus === 'DOWN' ? 'AVAILABILITY' : 'LATENCY',
        fingerprint,
        isRecovery: true,
      },
    });
    return;
  }

  await service.save();
}

export async function pollServices() {
  if (isRunning) {
    return { skipped: true, checked: 0 };
  }

  isRunning = true;
  try {
    const services = await Service.find({
      'healthCheck.enabled': true,
      'healthCheck.url': { $ne: null },
    });

    await Promise.allSettled(services.map((service) => checkSingleService(service)));
    return { skipped: false, checked: services.length };
  } finally {
    isRunning = false;
  }
}

export function startHealthPoller(intervalMs) {
  if (timer) return;
  timer = setInterval(() => {
    pollServices().catch((err) => {
      console.error('Health poller error:', err.message);
    });
  }, intervalMs);
}

export function stopHealthPoller() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
