import { prisma } from '../../lib/prisma.js';
import { creditWallet } from '../wallets/service.js';
import { maybeCreditReferralBonus } from '../referrals/service.js';
import { addDays } from '../../lib/date.js';

// This is the single most consequential flow in the platform: approving a
// deposit (a) activates the linked investment, (b) credits the investor's
// Investment Wallet for the principal now "at work", (c) pays the
// referrer's one-time bonus if this is the referred user's first approved
// investment, and (d) writes an audit trail — all inside ONE database
// transaction, so it's impossible for e.g. the investment to activate
// without the wallet being credited, or vice versa (Phase 3 §1, Phase 4 §9.2).
export async function approveDeposit(adminId: string, depositId: string) {
  const deposit = await prisma.deposit.findUnique({
    where: { id: depositId },
    include: { investment: { include: { plan: true } } },
  });
  if (!deposit) {
    return { success: false as const, deposit: null, investment: null, errors: [{ code: 'NOT_FOUND', message: 'Deposit not found.' }] };
  }
  if (deposit.status !== 'PENDING') {
    return {
      success: false as const,
      deposit,
      investment: deposit.investment ?? null,
      errors: [{ code: 'DEPOSIT_ALREADY_REVIEWED', message: 'This deposit has already been reviewed.' }],
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedDeposit = await tx.deposit.update({
      where: { id: depositId },
      data: { status: 'APPROVED', reviewedById: adminId, reviewedAt: new Date() },
    });

    let updatedInvestment = deposit.investment;
    if (updatedInvestment) {
      const startDate = new Date();
      const endDate = addDays(startDate, updatedInvestment.plan.durationDays);
      updatedInvestment = await tx.investment.update({
        where: { id: updatedInvestment.id },
        data: { status: 'ACTIVE', startDate, endDate, approvedById: adminId, approvedAt: new Date() },
        include: { plan: true },
      });

      const investmentWallet = await tx.wallet.findUniqueOrThrow({
        where: { userId_type: { userId: updatedInvestment.userId, type: 'INVESTMENT' } },
      });
      await creditWallet(tx, {
        walletId: investmentWallet.id,
        amount: updatedInvestment.amount.toString(),
        type: 'INVESTMENT_PURCHASE',
        description: `Investment activated: ${updatedInvestment.plan.name}`,
        refs: { investmentId: updatedInvestment.id, depositId: updatedDeposit.id },
        createdById: adminId,
      });

      await maybeCreditReferralBonus(tx, updatedInvestment.userId, updatedInvestment.id, updatedInvestment.amount.toString());
    }

    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'deposit.approve',
        entityType: 'Deposit',
        entityId: depositId,
        beforeState: { status: 'PENDING' },
        afterState: { status: 'APPROVED' },
      },
    });

    return { deposit: updatedDeposit, investment: updatedInvestment };
  });

  // TODO: enqueue an investor notification (+ referrer notification if a
  // bonus was paid) once the notifications module and Redis pub/sub
  // subscription wiring (Phase 2 ADR-007, Phase 4 §8) are built out.

  return { success: true as const, deposit: result.deposit, investment: result.investment, errors: [] };
}

export async function rejectDeposit(adminId: string, depositId: string, reason: string) {
  const deposit = await prisma.deposit.findUnique({ where: { id: depositId } });
  if (!deposit) return { success: false as const, deposit: null, errors: [{ code: 'NOT_FOUND', message: 'Deposit not found.' }] };
  if (deposit.status !== 'PENDING') {
    return { success: false as const, deposit, errors: [{ code: 'DEPOSIT_ALREADY_REVIEWED', message: 'This deposit has already been reviewed.' }] };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const updatedDeposit = await tx.deposit.update({
      where: { id: depositId },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: reason },
    });
    if (deposit.investmentId) {
      await tx.investment.update({ where: { id: deposit.investmentId }, data: { status: 'REJECTED', adminNotes: reason } });
    }
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'deposit.reject',
        entityType: 'Deposit',
        entityId: depositId,
        afterState: { status: 'REJECTED', reason },
      },
    });
    return updatedDeposit;
  });

  return { success: true as const, deposit: updated, errors: [] };
}
