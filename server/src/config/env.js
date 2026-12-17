import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/vigil'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  POLL_INTERVAL_MS: z.coerce.number().int().min(1000).default(10000),
  ESCALATION_TICK_MS: z.coerce.number().int().min(1000).default(5000),
  DISCORD_WEBHOOK_URL: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
