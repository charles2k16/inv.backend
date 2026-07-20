import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../lib/env.js';
import { lockFundsAndRecord, unlockFundsAndReverse, releaseLockedFundsAndComplete } from '../wallets/service.js';

class InsufficientBalanceError extends Error {}

type RequestWithdrawalInput = {
  walletType: 'WITHDRAWABLE' | 'REFERRAL';
  amount: string | number;
  momoNumber: string;
  network: string;
  accountName: string;
};

// Funds are locked (balance -> lockedBalance) the instant a withdrawal is
// requested, not when an admin later approves it — this is what makes it
// impossible to request the same balance twice while a review is pending
// (FR-060, Phase 3 wallets.locked_balance).
export async function requestWithdrawal(userId: string, input: RequestWithdrawalInput) {
  const amount = new Decimal(input.amount);
  const minimumSetting = await prisma.setting.findUnique({ where: { key: 'withdrawal_minimum' } });
  const minimum = new Decimal((minimumSetting?.value as number | undefined) ?? env.WITHDRAWAL_MINIMUM);

  if (amount.lt(minimum)) {
    return {
      success: false as const,
      withdrawal: null,
      errors: [{ field: 'amount', code: 'AMOUNT_BELOW_MINIMUM', message: `Minimum withdrawal is ${minimum.toString()}.` }],
    };
  }

  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId_type: { userId, type: input.walletType } } });

  try {
    const withdrawal = await prisma.$transaction(async (tx) => {
      const created = await tx.withdrawal.create({
        data: {
          userId,
          walletId: wallet.id,
          amount: amount.toFixed(2),
          momoNumber: input.momoNumber,
          network: input.network,
          accountName: input.accountName,
          status: 'PENDING',
        },
      });
      const lockResult = await lockFundsAndRecord(tx, { walletId: wallet.id, amount, withdrawalId: created.id });
      if (!lockResult.ok) throw new InsufficientBalanceError();
      return created;
    });
    return { success: true as const, withdrawal, errors: [] };
  } catch (err) {
    if (err instanceof InsufficientBalanceError) {
      return {
        success: false as const,
        withdrawal: null,
        errors: [{ field: 'amount', code: 'INSUFFICIENT_BALANCE', message: 'Insufficient available balance for this withdrawal.' }],
      };
    }
    throw err;
  }
}

export async function approveWithdrawal(adminId: string, withdrawalId: string) {
  const withdrawal = await prisma.withdrawal.findUnique({ where: { id: withdrawalId } });
  if (!withdrawal) return { success: false as const, withdrawal: null, errors: [{ code: 'NOT_FOUND', message: 'Withdrawal not found.' }] };
  if (withdrawal.status !== 'PENDING') {
    return { success: false as const, withdrawal, errors: [{ code: 'WITHDRAWAL_ALREADY_REVIEWED', message: 'This withdrawal has already been reviewed.' }] };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const w = await tx.withdrawal.update({
      where: { id: withdrawalId },
      data: { status: 'APPROVED', reviewedById: adminId, reviewedAt: new Date() },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'withdrawal.approve', entityType: 'Withdrawal', entityId: withdrawalId, afterState: { status: 'APPROVED' } },
    });
    return w;
  });

  return { success: true as const, withdrawal: updated, errors: [] };
}

export async function rejectWithdrawal(adminId: string, withdrawalId: string, reason: string) {
  const withdrawal = await prisma.withdrawal.findUnique({ where: { id: withdrawalId } });
  if (!withdrawal) return { success: false as const, withdrawal: null, errors: [{ code: 'NOT_FOUND', message: 'Withdrawal not found.' }] };
  if (withdrawal.status !== 'PENDING') {
    return { success: false as const, withdrawal, errors: [{ code: 'WITHDRAWAL_ALREADY_REVIEWED', message: 'This withdrawal has already been reviewed.' }] };
  }

  const updated = await prisma.$transaction(async (tx) => {
    await unlockFundsAndReverse(tx, { walletId: withdrawal.walletId, amount: withdrawal.amount.toString(), withdrawalId });
    const w = await tx.withdrawal.update({
      where: { id: withdrawalId },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: reason },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'withdrawal.reject', entityType: 'Withdrawal', entityId: withdrawalId, afterState: { status: 'REJECTED', reason } },
    });
    return w;
  });

  return { success: true as const, withdrawal: updated, errors: [] };
}

export async function markWithdrawalPaid(adminId: string, withdrawalId: string, providerReference?: string) {
  const withdrawal = await prisma.withdrawal.findUnique({ where: { id: withdrawalId } });
  if (!withdrawal) return { success: false as const, withdrawal: null, errors: [{ code: 'NOT_FOUND', message: 'Withdrawal not found.' }] };
  if (withdrawal.status !== 'APPROVED') {
    return {
      success: false as const,
      withdrawal,
      errors: [{ code: 'WITHDRAWAL_NOT_APPROVED', message: 'Withdrawal must be approved before it can be marked paid.' }],
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    await releaseLockedFundsAndComplete(tx, { walletId: withdrawal.walletId, amount: withdrawal.amount.toString(), withdrawalId });
    const w = await tx.withdrawal.update({
      where: { id: withdrawalId },
      data: { status: 'PAID', paidAt: new Date(), providerReference },
    });
    await tx.auditLog.create({
      data: { actorId: adminId, action: 'withdrawal.mark_paid', entityType: 'Withdrawal', entityId: withdrawalId, afterState: { status: 'PAID' } },
    });
    return w;
  });

  return { success: true as const, withdrawal: updated, errors: [] };
}
