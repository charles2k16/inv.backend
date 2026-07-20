import Redis from 'ioredis';
import { env } from './env.js';

// Used by auth (OTP storage, revoked-refresh-token cache — Phase 3 §8's
// refinement of Phase 2 ADR-006) and, later, by settings hot-read caching
// (Phase 2 ADR-009) and BullMQ (not wired into this scaffold yet).
export const redis = new Redis(env.REDIS_URL);
