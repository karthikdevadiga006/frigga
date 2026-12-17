import { Incident } from '../models/Incident.js';
import { NotificationLog } from '../models/NotificationLog.js';
import { AppError } from '../utils/AppError.js';
import { diffSeconds, escapeRegex } from '../utils/helpers.js';

export async function listIncidents(filters) {
  const { status, severity, serviceId, search, page = 1, limit = 20 } = filters;
  const query = {};

  if (status) query.status = status;
  if (severity) query.severity = severity;
  if (serviceId) query.serviceId = serviceId;
  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ title: safeRegex }, { incidentKey: safeRegex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Incident.find(query)
      .populate('serviceId', 'name slug')
      .sort({ triggeredAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Incident.countDocuments(query),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getIncidentById(id) {
  const incident = await Incident.findById(id)
    .populate('serviceId', 'name slug escalationPolicy')
    .lean();

  if (!incident) {
    throw new AppError(404, 'NOT_FOUND', 'Incident not found');
  }

  const notifications = await NotificationLog.find({ incidentId: id })
    .sort({ createdAt: -1 })
    .lean();

  return { incident, notifications };
}

export async function acknowledgeIncident(id, actor) {
  const existing = await Incident.findById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Incident not found');
  }

  if (existing.status !== 'TRIGGERED') {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot acknowledge incident in ${existing.status} state`
    );
  }

  const now = new Date();
  const mttaSeconds = diffSeconds(existing.triggeredAt, now);

  const updated = await Incident.findOneAndUpdate(
    { _id: id, status: 'TRIGGERED' },
    {
      $set: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: now,
        mttaSeconds,
      },
      $push: {
        timeline: {
          $each: [
            {
              type: 'ACKNOWLEDGED',
              message: `Acknowledged by ${actor} (MTTA: ${mttaSeconds}s)`,
              actor,
              timestamp: now,
            },
          ],
          $slice: -200,
        },
      },
    },
    { new: true }
  ).populate('serviceId', 'name slug escalationPolicy');

  if (!updated) {
    throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Incident state changed concurrently');
  }

  return updated;
}

export async function resolveIncident(id, actor, rootCause) {
  const existing = await Incident.findById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Incident not found');
  }

  if (existing.status === 'RESOLVED') {
    throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Incident is already RESOLVED');
  }

  const now = new Date();
  const mttrSeconds = diffSeconds(existing.triggeredAt, now);

  const updated = await Incident.findOneAndUpdate(
    { _id: id, status: { $in: ['TRIGGERED', 'ACKNOWLEDGED'] } },
    {
      $set: {
        status: 'RESOLVED',
        isOpen: false,
        resolvedAt: now,
        mttrSeconds,
        rootCause,
      },
      $push: {
        timeline: {
          $each: [
            {
              type: 'RESOLVED',
              message: `Resolved by ${actor} (MTTR: ${mttrSeconds}s). Root cause: ${rootCause}`,
              actor,
              timestamp: now,
            },
          ],
          $slice: -200,
        },
      },
    },
    { new: true }
  ).populate('serviceId', 'name slug escalationPolicy');

  if (!updated) {
    throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Incident state changed concurrently');
  }

  return updated;
}

export async function addIncidentNote(id, actor, message) {
  const now = new Date();
  const updated = await Incident.findByIdAndUpdate(
    id,
    {
      $push: {
        timeline: {
          $each: [
            {
              type: 'NOTE',
              message,
              actor,
              timestamp: now,
            },
          ],
          $slice: -200,
        },
      },
    },
    { new: true }
  ).populate('serviceId', 'name slug escalationPolicy');

  if (!updated) {
    throw new AppError(404, 'NOT_FOUND', 'Incident not found');
  }

  return updated;
}

export async function getIncidentMetrics() {
  const [openCritCount, openWarnCount, agg] = await Promise.all([
    Incident.countDocuments({ isOpen: true, severity: 'CRIT' }),
    Incident.countDocuments({ isOpen: true, severity: 'WARN' }),
    Incident.aggregate([
      {
        $group: {
          _id: null,
          suppressedAlerts: { $sum: { $subtract: ['$alertCount', 1] } },
          avgMttaSeconds: { $avg: '$mttaSeconds' },
          avgMttrSeconds: { $avg: '$mttrSeconds' },
        },
      },
    ]),
  ]);

  const stats = agg[0] || {
    suppressedAlerts: 0,
    avgMttaSeconds: null,
    avgMttrSeconds: null,
  };

  return {
    openCritCount,
    openWarnCount,
    suppressedAlerts: stats.suppressedAlerts || 0,
    avgMttaSeconds:
      stats.avgMttaSeconds !== null && stats.avgMttaSeconds !== undefined
        ? Math.round(stats.avgMttaSeconds)
        : null,
    avgMttrSeconds:
      stats.avgMttrSeconds !== null && stats.avgMttrSeconds !== undefined
        ? Math.round(stats.avgMttrSeconds)
        : null,
  };
}
