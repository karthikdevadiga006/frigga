import { z } from 'zod';

const httpUrlSchema = z
  .string()
  .trim()
  .url('Health check URL must be a valid URL')
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Health check URL must use http or https' }
  );

const escalationLevelSchema = z.object({
  level: z.coerce.number().int().min(1),
  responderName: z.string().trim().min(1, 'responderName is required').max(100),
  role: z.string().trim().min(1, 'role is required').max(100),
  contact: z.string().trim().min(1, 'contact is required').max(150),
});

const escalationPolicySchema = z.object({
  escalateAfterSeconds: z.coerce.number().int().min(10).max(3600).default(30),
  levels: z
    .array(escalationLevelSchema)
    .min(1, 'At least a level 1 responder is required')
    .refine(
      (levels) => {
        const sorted = [...levels].sort((a, b) => a.level - b.level);
        return sorted.every((item, idx) => item.level === idx + 1);
      },
      { message: 'Escalation levels must be consecutive starting from 1' }
    ),
});

const healthCheckSchema = z.object({
  enabled: z.boolean().default(true),
  url: z
    .union([httpUrlSchema, z.literal(''), z.null()])
    .optional()
    .transform((val) => (val === '' ? null : val ?? null)),
  timeoutMs: z.coerce.number().int().min(100).max(30000).default(2000),
  latencyThresholdMs: z.coerce.number().int().min(50).max(30000).default(1000),
  failureThreshold: z.coerce.number().int().min(1).max(20).default(2),
});

export const createServiceSchema = z.object({
  name: z.string().trim().min(1, 'Service name is required').max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
  description: z.string().trim().max(500).optional().default(''),
  healthCheck: healthCheckSchema.optional().default({}),
  escalationPolicy: escalationPolicySchema,
});

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    healthCheck: healthCheckSchema.partial().optional(),
    escalationPolicy: escalationPolicySchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });
