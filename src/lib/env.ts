import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  // Optional for now — without it, OTP / revoked-token cache use in-memory storage.
  REDIS_URL: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(172800),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  OTP_TTL_SECONDS: z.coerce.number().default(300),
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  REFERRAL_BONUS_PERCENT_DEFAULT: z.coerce.number().default(20),
  WITHDRAWAL_MINIMUM: z.coerce.number().default(100),
});

// Fail fast: the app should never boot half-configured (Phase 2 §6.3).
export const env = envSchema.parse(process.env);
