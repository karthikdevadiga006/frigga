import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const objectIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid resource ID'),
});

export const acknowledgeIncidentSchema = z.object({
  actor: z.string().trim().min(1, 'actor is required').max(100),
});

export const resolveIncidentSchema = z.object({
  actor: z.string().trim().min(1, 'actor is required').max(100),
  rootCause: z
    .string()
    .trim()
    .min(1, 'rootCause is required')
    .max(1000, 'rootCause must be at most 1000 characters'),
});

export const addNoteSchema = z.object({
  actor: z.string().trim().min(1, 'actor is required').max(100),
  message: z
    .string()
    .trim()
    .min(1, 'message is required')
    .max(1000, 'message must be at most 1000 characters'),
});

export const listIncidentsQuerySchema = z.object({
  status: z.enum(['TRIGGERED', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
  severity: z.enum(['CRIT', 'WARN']).optional(),
  serviceId: z.string().regex(objectIdRegex, 'Invalid serviceId').optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
