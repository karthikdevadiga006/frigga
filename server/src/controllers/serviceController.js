import { Service } from '../models/Service.js';
import { AppError } from '../utils/AppError.js';

export async function list(_req, res) {
  const services = await Service.find().sort({ createdAt: 1 }).lean();
  return res.json({ success: true, data: services });
}

export async function create(req, res) {
  const service = await Service.create(req.body);
  return res.status(201).json({ success: true, data: service });
}

export async function update(req, res) {
  const existing = await Service.findById(req.params.id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Service not found');
  }

  if (req.body.name !== undefined) existing.name = req.body.name;
  if (req.body.description !== undefined) existing.description = req.body.description;
  if (req.body.healthCheck) {
    Object.assign(existing.healthCheck, req.body.healthCheck);
  }
  if (req.body.escalationPolicy) {
    existing.escalationPolicy = req.body.escalationPolicy;
  }

  await existing.save();
  return res.json({ success: true, data: existing });
}
