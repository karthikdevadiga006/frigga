import { Router } from 'express';
import * as incidentController from '../controllers/incidentController.js';
import { validate } from '../middleware/validate.js';
import {
  acknowledgeIncidentSchema,
  addNoteSchema,
  listIncidentsQuerySchema,
  objectIdParamSchema,
  resolveIncidentSchema,
} from '../validators/incidentValidator.js';

const router = Router();

router.get('/', validate(listIncidentsQuerySchema, 'query'), incidentController.list);
router.get('/metrics', incidentController.metrics);
router.get('/:id', validate(objectIdParamSchema, 'params'), incidentController.getById);
router.patch(
  '/:id/acknowledge',
  validate(objectIdParamSchema, 'params'),
  validate(acknowledgeIncidentSchema),
  incidentController.acknowledge
);
router.patch(
  '/:id/resolve',
  validate(objectIdParamSchema, 'params'),
  validate(resolveIncidentSchema),
  incidentController.resolve
);
router.post(
  '/:id/notes',
  validate(objectIdParamSchema, 'params'),
  validate(addNoteSchema),
  incidentController.addNote
);

export default router;
