import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many webhook requests, please try again shortly',
      },
    });
  },
});
