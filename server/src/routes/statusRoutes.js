import { Router } from 'express';
import { getPublicStatus } from '../controllers/statusController.js';

const router = Router();

router.get('/', getPublicStatus);

export default router;
