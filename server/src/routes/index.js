import { Router } from 'express';
import eventRoutes from './eventRoutes.js';
import incidentRoutes from './incidentRoutes.js';
import serviceRoutes from './serviceRoutes.js';
import statusRoutes from './statusRoutes.js';
import webhookRoutes from './webhookRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', uptime: process.uptime() } });
});

router.use('/webhooks', webhookRoutes);
router.use('/incidents', incidentRoutes);
router.use('/services', serviceRoutes);
router.use('/events', eventRoutes);
router.use('/status', statusRoutes);

export default router;
