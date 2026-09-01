import argon2 from 'argon2';
import { randomInt } from 'crypto';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { env } from '../../lib/env.js';
import type { UserError } from '../../errors/AppError.js';
import { ensureWallets } from '../wallets/service.js';
import { generateReferralCode, recordReferral } from '../referrals/service.js';
import { signAccessToken, generateRefreshToken, hashRefreshToken } from './jwt.js';

const MIN_AGE_YEARS = 18;
const REVOKED_TTL_SECONDS = 60 * 60 * 24 * 31; // outlives any refresh token's max lifetime

type RegisterInput = {
  firstName: string;
  lastName: string;
  mobileNumber: string;
  dateOfBirth: Date;
  password: string;
  referralCode?: string;
};

export async function register(input: RegisterInput) {
  const errors: UserError[] = [];

  if (calculateAge(input.dateOfBirth) < MIN_AGE_YEARS) {
    errors.push({ field: 'dateOfBirth', code: 'UNDERAGE', message: `You must be at least ${MIN_AGE_YEARS} to register.` });
  }

  const existing = await prisma.user.findUnique({ where: { mobileNumber: input.mobileNumber } });
  if (existing) {
    errors.push({ field: 'mobileNumber', code: 'MOBILE_ALREADY_REGISTERED', message: 'This mobile number is already registered.' });
  }

  let referrer: { id: string } | null = null;
  if (input.referralCode) {
    referrer = await prisma.user.findUnique({ where: { referralCode: input.referralCode }, select: { id: true } });
    if (!referrer) {
      errors.push({ field: 'referralCode', code: 'INVALID_REFERRAL_CODE', message: 'That referral code was not found.' });
    }
  }

  if (errors.length > 0) return { success: false as const, user: null, errors };

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const referralCode = await generateReferralCode();

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        mobileNumber: input.mobileNumber,
        dateOfBirth: input.dateOfBirth,
        passwordHash,
        referralCode,
      },
    });
    await ensureWallets(tx, created.id);
    if (referrer) {
      await recordReferral(tx, { referrerId: referrer.id, referredUserId: created.id, referralCodeUsed: input.referralCode! });
    }
    return created;
  });

  return { success: true as const, user, errors: [] as UserError[] };
}

export async function login(mobileNumber: string, password: string, deviceLabel?: string) {
  const genericError: UserError = { code: 'INVALID_CREDENTIALS', message: 'Incorrect mobile number or password.' };
  const user = await prisma.user.findUnique({ where: { mobileNumber } });
  if (!user) return { success: false as const, errors: [genericError] };

  if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
    return {
      success: false as const,
      errors: [{ code: 'ACCOUNT_UNAVAILABLE', message: 'This account cannot sign in right now. Please contact support.' }],
    };
  }

  const validPassword = await argon2.verify(user.passwordHash, password);
  if (!validPassword) return { success: false as const, errors: [genericError] };

  const { accessToken, refreshToken } = await issueInvestorSession(user, deviceLabel);
  return { success: true as const, accessToken, refreshToken, user, errors: [] as UserError[] };
}

const WEAK_PINS = new Set(['000000', '111111', '123456', '654321', '121212', '112233']);

function validatePin(pin: string, confirmPin?: string): UserError[] {
  const errors: UserError[] = [];
  if (!/^\d{6}$/.test(pin)) {
    errors.push({ field: 'pin', code: 'INVALID_PIN', message: 'PIN must be exactly 6 digits.' });
  } else if (WEAK_PINS.has(pin)) {
    errors.push({ field: 'pin', code: 'WEAK_PIN', message: 'Choose a less obvious PIN.' });
  }
  if (confirmPin !== undefined && pin !== confirmPin) {
    errors.push({ field: 'confirmPin', code: 'PIN_MISMATCH', message: 'PINs do not match.' });
  }
  return errors;
}

async function issueInvestorSession(user: { id: string }, deviceLabel?: string) {
  const session = await prisma.session.create({ data: { userId: user.id, deviceLabel } });
  const { raw, hash } = generateRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({ data: { sessionId: session.id, tokenHash: hash, expiresAt } });
  const accessToken = signAccessToken({ sub: user.id, aud: 'investor', sessionId: session.id });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { accessToken, refreshToken: raw };
}

export async function loginWithPin(mobileNumber: string, pin: string, deviceLabel?: string) {
  const genericError: UserError = { code: 'INVALID_CREDENTIALS', message: 'Incorrect mobile number or PIN.' };
  const user = await prisma.user.findUnique({ where: { mobileNumber } });
  if (!user || !user.pinHash) {
    return {
      success: false as const,
      errors: user
        ? [{ code: 'PIN_NOT_SET', message: 'Set up your PIN first — log in with your password once.' }]
        : [genericError],
    };
  }

  if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
    return {
      success: false as const,
      errors: [{ code: 'ACCOUNT_UNAVAILABLE', message: 'This account cannot sign in right now. Please contact support.' }],
    };
  }

  if (!/^\d{6}$/.test(pin)) {
    return { success: false as const, errors: [{ field: 'pin', code: 'INVALID_PIN', message: 'PIN must be exactly 6 digits.' }] };
  }

  const validPin = await argon2.verify(user.pinHash, pin);
  if (!validPin) return { success: false as const, errors: [genericError] };

  const { accessToken, refreshToken } = await issueInvestorSession(user, deviceLabel);
  return { success: true as const, accessToken, refreshToken, user, errors: [] as UserError[] };
}

export async function setPin(userId: string, pin: string, confirmPin: string) {
  const errors = validatePin(pin, confirmPin);
  if (errors.length > 0) return { success: false as const, user: null, errors };

  const pinHash = await argon2.hash(pin, { type: argon2.argon2id });
  const user = await prisma.user.update({ where: { id: userId }, data: { pinHash } });
  return { success: true as const, user, errors: [] as UserError[] };
}

export async function resetPinWithPassword(
  mobileNumber: string,
  password: string,
  pin: string,
  confirmPin: string,
) {
  const genericError: UserError = { code: 'INVALID_CREDENTIALS', message: 'Incorrect mobile number or password.' };
  const user = await prisma.user.findUnique({ where: { mobileNumber } });
  if (!user) return { success: false as const, user: null, errors: [genericError] };

  if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
    return {
      success: false as const,
      user: null,
      errors: [{ code: 'ACCOUNT_UNAVAILABLE', message: 'This account cannot be updated right now. Please contact support.' }],
    };
  }

  const validPassword = await argon2.verify(user.passwordHash, password);
  if (!validPassword) return { success: false as const, user: null, errors: [genericError] };

  return setPin(user.id, pin, confirmPin);
}

// Admin login mirrors investor login's password-check shape but is
// intentionally simpler on session durability (short-lived access token
// only, no refresh-token rotation yet) — flagged in README as the first
// thing to bring up to parity before relying on long-lived admin sessions.
export async function adminLogin(email: string, password: string) {
  const genericError: UserError = { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' };
  const admin = await prisma.adminAccount.findUnique({
    where: { email },
    include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!admin || admin.status !== 'ACTIVE') return { success: false as const, errors: [genericError] };

  const validPassword = await argon2.verify(admin.passwordHash, password);
  if (!validPassword) return { success: false as const, errors: [genericError] };

  const permissions = Array.from(
    new Set(admin.roles.flatMap((ar) => ar.role.permissions.map((rp) => rp.permission.code))),
  );

  const accessToken = signAccessToken({ sub: admin.id, aud: 'admin', permissions });
  const { raw: refreshToken, hash: refreshHash } = generateRefreshToken();
  const refreshTtlSeconds = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;
  await redis.set(`admin-refresh:${refreshHash}`, admin.id, 'EX', refreshTtlSeconds);

  await prisma.adminAccount.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });

  return {
    success: true as const,
    accessToken,
    refreshToken,
    admin,
    errors: [] as UserError[],
  };
}

export async function refreshAdminAccessToken(rawRefreshToken: string) {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const adminId = await redis.get(`admin-refresh:${tokenHash}`);
  if (!adminId) {
    return { success: false as const, errors: [{ code: 'INVALID_REFRESH_TOKEN', message: 'Please log in again.' }] };
  }

  const admin = await prisma.adminAccount.findUnique({
    where: { id: adminId },
    include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  if (!admin || admin.status !== 'ACTIVE') {
    await redis.del(`admin-refresh:${tokenHash}`);
    return { success: false as const, errors: [{ code: 'INVALID_REFRESH_TOKEN', message: 'Please log in again.' }] };
  }

  const permissions = Array.from(
    new Set(admin.roles.flatMap((ar) => ar.role.permissions.map((rp) => rp.permission.code))),
  );

  // Rotate: invalidate old refresh, issue new pair.
  await redis.del(`admin-refresh:${tokenHash}`);
  const accessToken = signAccessToken({ sub: admin.id, aud: 'admin', permissions });
  const { raw: refreshToken, hash: refreshHash } = generateRefreshToken();
  const refreshTtlSeconds = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;
  await redis.set(`admin-refresh:${refreshHash}`, admin.id, 'EX', refreshTtlSeconds);

  return { success: true as const, accessToken, refreshToken, errors: [] as UserError[] };
}

export async function refreshAccessToken(rawRefreshToken: string) {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const revoked = await redis.get(`revoked-refresh:${tokenHash}`);
  if (revoked) {
    return { success: false as const, errors: [{ code: 'TOKEN_REVOKED', message: 'Session has been revoked. Please log in again.' }] };
  }

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { session: true } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    return { success: false as const, errors: [{ code: 'INVALID_REFRESH_TOKEN', message: 'Please log in again.' }] };
  }

  // Rotation: the old token is immediately invalidated and replaced.
  const { raw, hash } = generateRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } }),
    prisma.refreshToken.create({ data: { sessionId: stored.sessionId, tokenHash: hash, expiresAt, rotatedFromId: stored.id } }),
  ]);

  const accessToken = signAccessToken({ sub: stored.session.userId, aud: 'investor', sessionId: stored.sessionId });
  return { success: true as const, accessToken, refreshToken: raw, errors: [] as UserError[] };
}

export async function logout(sessionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    const tokens = await tx.refreshToken.findMany({ where: { sessionId, revokedAt: null } });
    await tx.refreshToken.updateMany({ where: { sessionId }, data: { revokedAt: new Date() } });
    await Promise.all(tokens.map((t) => redis.set(`revoked-refresh:${t.tokenHash}`, '1', 'EX', REVOKED_TTL_SECONDS)));
  });
  return { success: true as const, errors: [] as UserError[] };
}

const OTP_PREFIX = 'otp';

export async function requestOtp(mobileNumber: string, purpose: string) {
  const code = randomInt(100000, 999999).toString();
  await redis.set(`${OTP_PREFIX}:${purpose}:${mobileNumber}`, code, 'EX', env.OTP_TTL_SECONDS);
  // TODO: send via SMS provider once that integration exists (PRD lists SMS as "future").
  // Logged instead of sent, for local/dev use only.
  console.log(`[dev-only] OTP for ${mobileNumber} (${purpose}): ${code}`);
  return { success: true as const, expiresInSeconds: env.OTP_TTL_SECONDS, errors: [] as UserError[] };
}

export async function verifyOtp(mobileNumber: string, code: string, purpose: string) {
  const key = `${OTP_PREFIX}:${purpose}:${mobileNumber}`;
  const stored = await redis.get(key);
  if (!stored || stored !== code) {
    return { success: false as const, errors: [{ code: 'INVALID_OTP', message: 'That code is invalid or has expired.' }] };
  }
  await redis.del(key);
  if (purpose === 'MOBILE_VERIFICATION') {
    await prisma.user.update({ where: { mobileNumber }, data: { mobileVerifiedAt: new Date() } });
  }
  return { success: true as const, errors: [] as UserError[] };
}

// Per FR-005: a password reset invalidates every existing session — not
// just the device the reset happened on.
export async function resetPassword(mobileNumber: string, otpCode: string, newPassword: string) {
  const verified = await verifyOtp(mobileNumber, otpCode, 'PASSWORD_RESET');
  if (!verified.success) return verified;

  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  const user = await prisma.user.update({ where: { mobileNumber }, data: { passwordHash } });

  await prisma.$transaction(async (tx) => {
    const sessions = await tx.session.findMany({ where: { userId: user.id, revokedAt: null } });
    await tx.session.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });
    const tokens = await tx.refreshToken.findMany({
      where: { sessionId: { in: sessions.map((s) => s.id) }, revokedAt: null },
    });
    await tx.refreshToken.updateMany({ where: { sessionId: { in: sessions.map((s) => s.id) } }, data: { revokedAt: new Date() } });
    await Promise.all(tokens.map((t) => redis.set(`revoked-refresh:${t.tokenHash}`, '1', 'EX', REVOKED_TTL_SECONDS)));
  });

  return { success: true as const, errors: [] as UserError[] };
}

function calculateAge(dob: Date): number {
  const diffMs = Date.now() - dob.getTime();
  return new Date(diffMs).getUTCFullYear() - 1970;
}

export async function updateProfile(userId: string, input: { firstName?: string; lastName?: string }) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.firstName ? { firstName: input.firstName } : {}),
      ...(input.lastName ? { lastName: input.lastName } : {}),
    },
  });
  return { success: true as const, user, errors: [] as UserError[] };
}
