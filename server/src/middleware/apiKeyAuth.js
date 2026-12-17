import crypto from 'node:crypto';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/AppError.js';

function keysMatch(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function apiKeyAuth(req, _res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || typeof apiKey !== 'string') {
    return next(new AppError(401, 'UNAUTHORIZED', 'Missing x-api-key header'));
  }

  const slug = req.body?.serviceSlug;
  if (!slug) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'serviceSlug is required'));
  }

  const service = await Service.findOne({ slug: String(slug).toLowerCase() });
  if (!service) {
    return next(new AppError(404, 'NOT_FOUND', `Service '${slug}' not found`));
  }

  if (!keysMatch(apiKey, service.apiKey)) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Invalid API key'));
  }

  req.service = service;
  return next();
}
