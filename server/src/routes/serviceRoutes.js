import { Router } from 'express';
import * as serviceController from '../controllers/serviceController.js';
import { validate } from '../middleware/validate.js';
import { objectIdParamSchema } from '../validators/incidentValidator.js';
import { createServiceSchema, updateServiceSchema } from '../validators/serviceValidator.js';

const router = Router();

router.get('/', serviceController.list);
router.post('/', validate(createServiceSchema), serviceController.create);
router.put(
  '/:id',
  validate(objectIdParamSchema, 'params'),
  validate(updateServiceSchema),
  serviceController.update
);

export default router;
