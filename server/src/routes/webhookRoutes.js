import { Router } from 'express';
import { receiveAlert } from '../controllers/webhookController.js';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import { webhookRateLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { webhookAlertSchema } from '../validators/webhookValidator.js';

const router = Router();

router.post('/alerts', webhookRateLimiter, apiKeyAuth, validate(webhookAlertSchema), receiveAlert);

export default router;
