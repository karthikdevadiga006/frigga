import { EventLog } from '../models/EventLog.js';

export async function list(req, res) {
  const limit = Math.min(Number(req.query.limit) || 25, 100);
  const events = await EventLog.find()
    .populate('serviceId', 'name slug')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return res.json({ success: true, data: events });
}
