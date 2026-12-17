import { z } from 'zod';

const CATEGORIES = ['AVAILABILITY', 'LATENCY', 'RESOURCE', 'SECURITY', 'COST'];

export const webhookAlertSchema = z.object({
  serviceSlug: z.string().trim().min(1, 'serviceSlug is required').max(100),
  title: z.string().trim().min(1, 'title is required').max(200, 'title must be at most 200 characters'),
  description: z.string().trim().max(2000).optional().default(''),
  severity: z.enum(['CRIT', 'WARN', 'INFO']),
  category: z.enum(CATEGORIES).default('RESOURCE'),
  fingerprint: z.string().trim().min(1).max(200).optional(),
  isRecovery: z.boolean().default(false),
  metadata: z
    .record(z.unknown())
    .optional()
    .default({})
    .refine((val) => JSON.stringify(val).length <= 10240, {
      message: 'metadata exceeds 10KB size limit',
    }),
});
