import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'crypto';
import { env } from '../../lib/env.js';

type AccessTokenPayload = {
  sub: string;
  aud: 'investor' | 'admin';
  sessionId?: string;
  permissions?: string[];
};

export function signAccessToken(payload: AccessTokenPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL_SECONDS });
}

// Refresh tokens are opaque random strings, never JWTs — only their SHA-256
// hash is stored (Phase 3 `refresh_tokens.token_hash`), so a database leak
// alone can never be used to mint a valid session (Phase 2 ADR-006).
export function generateRefreshToken() {
  const raw = randomBytes(48).toString('hex');
  const hash = createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

export function hashRefreshToken(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}
