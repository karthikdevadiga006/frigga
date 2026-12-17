import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';

export async function getPublicStatus(_req, res) {
  const [services, activeIncidents] = await Promise.all([
    Service.find()
      .select('name slug description healthCheck.lastStatus healthCheck.lastCheckedAt')
      .sort({ name: 1 })
      .lean(),
    Incident.find({ isOpen: true })
      .populate('serviceId', 'name slug')
      .select('incidentKey serviceId title severity status triggeredAt')
      .sort({ triggeredAt: -1 })
      .lean(),
  ]);

  const hasDown = services.some((s) => s.healthCheck?.lastStatus === 'DOWN');
  const hasDegraded = services.some((s) => s.healthCheck?.lastStatus === 'DEGRADED');
  const hasOpenCrit = activeIncidents.some((i) => i.severity === 'CRIT');

  let overallStatus = 'OPERATIONAL';
  if (hasDown || hasOpenCrit) {
    overallStatus = 'MAJOR_OUTAGE';
  } else if (hasDegraded || activeIncidents.length > 0) {
    overallStatus = 'DEGRADED';
  }

  return res.json({
    success: true,
    data: {
      overallStatus,
      services,
      activeIncidents,
    },
  });
}
