import { Counter } from '../models/Counter.js';
import { EventLog } from '../models/EventLog.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/AppError.js';
import { diffSeconds, slugify } from '../utils/helpers.js';
import { dispatchNotification } from './dispatchService.js';

const DEDUP_MILESTONES = new Set([2, 5, 10, 25, 50, 100]);
const FLAPPING_WINDOW_MS = 30 * 60 * 1000;

function buildFingerprint(service, payload) {
  if (payload.fingerprint) {
    return payload.fingerprint;
  }
  const category = (payload.category || 'RESOURCE').toLowerCase();
  return `${service.slug}:${category}:${slugify(payload.title)}`;
}

async function tryDeduplicate(serviceId, fingerprint, now) {
  const updated = await Incident.findOneAndUpdate(
    { serviceId, fingerprint, isOpen: true },
    {
      $inc: { alertCount: 1 },
      $set: { lastSeenAt: now },
    },
    { new: true }
  );

  if (!updated) {
    return null;
  }

  if (DEDUP_MILESTONES.has(updated.alertCount)) {
    await Incident.updateOne(
      { _id: updated._id },
      {
        $push: {
          timeline: {
            $each: [
              {
                type: 'DEDUPLICATED',
                message: `Duplicate alert suppressed (total count: ${updated.alertCount})`,
                actor: 'dedup-engine',
                timestamp: now,
              },
            ],
            $slice: -200,
          },
        },
      }
    );
  }

  return updated;
}

export async function ingestAlert({ service: preloadedService, payload, source = 'WEBHOOK' }) {
  const now = new Date();
  const service =
    preloadedService || (await Service.findOne({ slug: payload.serviceSlug.toLowerCase() }));

  if (!service) {
    throw new AppError(404, 'NOT_FOUND', `Service '${payload.serviceSlug}' not found`);
  }

  if (payload.severity === 'INFO') {
    const event = await EventLog.create({
      serviceId: service._id,
      title: payload.title,
      category: payload.category || 'RESOURCE',
      metadata: payload.metadata || {},
      createdAt: now,
    });

    return {
      action: 'EVENT_LOGGED',
      statusCode: 202,
      event,
    };
  }

  const fingerprint = buildFingerprint(service, payload);

  if (payload.isRecovery) {
    const openIncident = await Incident.findOne({
      serviceId: service._id,
      fingerprint,
      isOpen: true,
    });

    if (!openIncident) {
      return {
        action: 'NO_ACTIVE_INCIDENT',
        statusCode: 200,
      };
    }

    const actor = source === 'HEALTH_POLLER' ? 'health-poller' : 'webhook';

    if (openIncident.status === 'TRIGGERED') {
      const mttrSeconds = diffSeconds(openIncident.triggeredAt, now);
      const resolved = await Incident.findOneAndUpdate(
        { _id: openIncident._id, status: 'TRIGGERED', isOpen: true },
        {
          $set: {
            status: 'RESOLVED',
            isOpen: false,
            resolvedAt: now,
            mttrSeconds,
            rootCause: 'Auto-resolved after recovery signal',
          },
          $push: {
            timeline: {
              $each: [
                {
                  type: 'AUTO_RESOLVED',
                  message: 'Recovery signal received while TRIGGERED; incident auto-resolved',
                  actor,
                  timestamp: now,
                },
              ],
              $slice: -200,
            },
          },
        },
        { new: true }
      );

      if (resolved) {
        return {
          action: 'AUTO_RESOLVED',
          statusCode: 200,
          incident: resolved,
        };
      }
    }

    const noted = await Incident.findByIdAndUpdate(
      openIncident._id,
      {
        $push: {
          timeline: {
            $each: [
              {
                type: 'NOTE',
                message: 'Recovery signal received while incident is acknowledged',
                actor,
                timestamp: now,
              },
            ],
            $slice: -200,
          },
        },
      },
      { new: true }
    );

    return {
      action: 'RECOVERY_NOTED',
      statusCode: 200,
      incident: noted,
    };
  }

  const deduplicated = await tryDeduplicate(service._id, fingerprint, now);
  if (deduplicated) {
    return {
      action: 'DEDUPLICATED',
      statusCode: 200,
      deduplicated: true,
      incident: deduplicated,
    };
  }

  const windowStart = new Date(now.getTime() - FLAPPING_WINDOW_MS);
  const recentResolvedCount = await Incident.countDocuments({
    serviceId: service._id,
    fingerprint,
    status: 'RESOLVED',
    resolvedAt: { $gte: windowStart },
  });

  const sortedLevels = [...service.escalationPolicy.levels].sort((a, b) => a.level - b.level);
  const level1 = sortedLevels[0];
  const incidentKey = await Counter.nextIncidentKey();

  try {
    const incident = await Incident.create({
      incidentKey,
      serviceId: service._id,
      title: payload.title,
      description: payload.description || '',
      severity: payload.severity,
      category: payload.category || 'RESOURCE',
      source,
      fingerprint,
      status: 'TRIGGERED',
      isOpen: true,
      alertCount: 1,
      lastSeenAt: now,
      isFlapping: recentResolvedCount >= 2,
      currentEscalationLevel: level1.level,
      assignedTo: level1.responderName,
      lastEscalatedAt: now,
      escalationExhausted: false,
      triggeredAt: now,
      timeline: [
        {
          type: 'TRIGGERED',
          message: `Incident opened (${payload.severity}) and assigned to ${level1.responderName}`,
          actor: source === 'HEALTH_POLLER' ? 'health-poller' : 'webhook',
          timestamp: now,
        },
      ],
    });

    await dispatchNotification(incident, service, level1);

    return {
      action: 'CREATED',
      statusCode: 201,
      deduplicated: false,
      incident,
    };
  } catch (err) {
    if (err.code === 11000) {
      const raceWinner = await tryDeduplicate(service._id, fingerprint, now);
      if (raceWinner) {
        return {
          action: 'DEDUPLICATED',
          statusCode: 200,
          deduplicated: true,
          incident: raceWinner,
        };
      }
    }
    throw err;
  }
}
