import argon2 from 'argon2';
import { randomBytes } from 'crypto';
import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import { creditWallet, debitWallet } from '../wallets/service.js';

export async function listUsers(filter?: {
  search?: string;
  status?: string;
  kycStatus?: string;
  first?: number;
  after?: string;
}) {
  const search = filter?.search?.trim();
  const take = Math.min(filter?.first ?? 100, 200);
  return prisma.user.findMany({
    where: {
      ...(filter?.status ? { status: filter.status as any } : {}),
      ...(filter?.kycStatus ? { kycStatus: filter.kycStatus as any } : {}),
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { mobileNumber: { contains: search } },
              { referralCode: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    ...(filter?.after ? { cursor: { id: filter.after }, skip: 1 } : {}),
    take,
  });
}

export async function getUser(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: {
      wallets: true,
      investments: {
        include: { plan: { include: { category: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
}

async function setUserStatus(adminId: string, userId: string, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED', reason?: string) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    return { success: false as const, errors: [{ code: 'NOT_FOUND', message: 'User not found.' }] };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status } });
    if (status === 'SUSPENDED' || status === 'BANNED') {
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: `user.${status.toLowerCase()}`,
        entityType: 'User',
        entityId: userId,
        beforeState: { status: existing.status },
        afterState: { status, reason: reason ?? null },
      },
    });
  });

  return { success: true as const, errors: [] as UserError[] };
}

export const suspendUser = (adminId: string, userId: string, reason: string) =>
  setUserStatus(adminId, userId, 'SUSPENDED', reason);
export const activateUser = (adminId: string, userId: string) => setUserStatus(adminId, userId, 'ACTIVE');
export const banUser = (adminId: string, userId: string, reason: string) =>
  setUserStatus(adminId, userId, 'BANNED', reason);

export async function resetUserPassword(adminId: string, userId: string) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    return { success: false as const, temporaryPassword: null, errors: [{ code: 'NOT_FOUND', message: 'User not found.' }] };
  }

  const temporaryPassword = randomBytes(6).toString('base64url').slice(0, 10);
  const passwordHash = await argon2.hash(temporaryPassword, { type: argon2.argon2id });

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.refreshToken.updateMany({
      where: { session: { userId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'user.reset_password',
        entityType: 'User',
        entityId: userId,
        afterState: { sessionsRevoked: true },
      },
    });
  });

  return { success: true as const, temporaryPassword, errors: [] as UserError[] };
}

export async function adjustUserBalance(
  adminId: string,
  input: { userId: string; walletType: 'INVESTMENT' | 'REFERRAL' | 'WITHDRAWABLE'; amount: string | number; reason: string },
) {
  const amount = new Decimal(input.amount);
  if (amount.eq(0)) {
    return {
      success: false as const,
      wallet: null,
      errors: [{ field: 'amount', code: 'INVALID', message: 'Amount must be non-zero.' }],
    };
  }
  if (!input.reason?.trim()) {
    return {
      success: false as const,
      wallet: null,
      errors: [{ field: 'reason', code: 'REQUIRED', message: 'Reason is required.' }],
    };
  }

  const wallet = await prisma.wallet.findUnique({
    where: { userId_type: { userId: input.userId, type: input.walletType } },
  });
  if (!wallet) {
    return { success: false as const, wallet: null, errors: [{ code: 'NOT_FOUND', message: 'Wallet not found.' }] };
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (amount.gt(0)) {
        await creditWallet(tx, {
          walletId: wallet.id,
          amount: amount.abs(),
          type: 'ADJUSTMENT',
          description: input.reason,
          createdById: adminId,
        });
      } else {
        const result = await debitWallet(tx, {
          walletId: wallet.id,
          amount: amount.abs(),
          type: 'ADJUSTMENT',
          description: input.reason,
          createdById: adminId,
        });
        if (!result.ok) {
          throw new Error('INSUFFICIENT_FUNDS');
        }
      }

      const next = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'wallet.adjust',
          entityType: 'Wallet',
          entityId: wallet.id,
          beforeState: { balance: wallet.balance.toString(), type: wallet.type },
          afterState: {
            balance: next.balance.toString(),
            amount: amount.toString(),
            reason: input.reason,
          },
        },
      });
      return next;
    });

    return { success: true as const, wallet: updated, errors: [] as UserError[] };
  } catch (e: any) {
    if (e?.message === 'INSUFFICIENT_FUNDS') {
      return {
        success: false as const,
        wallet: null,
        errors: [{ code: 'INSUFFICIENT_FUNDS', message: 'Wallet does not have enough balance for this debit.' }],
      };
    }
    throw e;
  }
}
