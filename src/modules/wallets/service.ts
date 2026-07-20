import { Prisma, WalletType, TransactionType } from '@prisma/client';
import Decimal from 'decimal.js';
import { AppError } from '../../errors/AppError.js';

type Tx = Prisma.TransactionClient;

// Ensures a new user has all three wallets. Called once at registration.
export async function ensureWallets(tx: Tx, userId: string) {
  for (const type of [WalletType.INVESTMENT, WalletType.REFERRAL, WalletType.WITHDRAWABLE]) {
    await tx.wallet.upsert({
      where: { userId_type: { userId, type } },
      update: {},
      create: { userId, type, balance: 0, lockedBalance: 0 },
    });
  }
}

type LedgerParams = {
  walletId: string;
  amount: Decimal.Value;
  type: TransactionType;
  description?: string;
  refs?: {
    investmentId?: string;
    depositId?: string;
    withdrawalId?: string;
    referralBonusId?: string;
    distributionLogId?: string;
  };
  createdById?: string;
};

// Credits never risk going negative, so a plain read-then-write is safe —
// unlike debitWallet below, which must guard against concurrent overdraw.
// This is the concrete implementation of Phase 3 §1 principle 1 ("the
// ledger is the source of truth") and Phase 2 ADR-009.
export async function creditWallet(tx: Tx, params: LedgerParams) {
  const amount = new Decimal(params.amount);
  if (amount.lte(0)) throw new AppError('VALIDATION_ERROR', 'Credit amount must be positive.');

  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: params.walletId } });
  const balanceBefore = new Decimal(wallet.balance.toString());
  const balanceAfter = balanceBefore.plus(amount);

  await tx.wallet.update({ where: { id: params.walletId }, data: { balance: balanceAfter.toFixed(2) } });

  return tx.walletTransaction.create({
    data: {
      walletId: params.walletId,
      type: params.type,
      amount: amount.toFixed(2),
      balanceBefore: balanceBefore.toFixed(2),
      balanceAfter: balanceAfter.toFixed(2),
      description: params.description,
      investmentId: params.refs?.investmentId,
      depositId: params.refs?.depositId,
      withdrawalId: params.refs?.withdrawalId,
      referralBonusId: params.refs?.referralBonusId,
      distributionLogId: params.refs?.distributionLogId,
      createdById: params.createdById,
    },
  });
}

// Debits use a conditional UPDATE (`WHERE balance >= amount`) instead of a
// read-then-write, so concurrent debit requests against the same wallet
// can never overdraw it — no raw SQL row locking needed; the database's
// own atomic UPDATE is the lock (Phase 1 FR-042, Phase 3 §6).
export async function debitWallet(
  tx: Tx,
  params: LedgerParams,
): Promise<{ ok: true; transaction: Awaited<ReturnType<typeof tx.walletTransaction.create>> } | { ok: false }> {
  const amount = new Decimal(params.amount);
  if (amount.lte(0)) throw new AppError('VALIDATION_ERROR', 'Debit amount must be positive.');

  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: params.walletId } });
  const balanceBefore = new Decimal(wallet.balance.toString());

  const updateResult = await tx.wallet.updateMany({
    where: { id: params.walletId, balance: { gte: amount.toFixed(2) } },
    data: { balance: { decrement: amount.toFixed(2) } },
  });
  if (updateResult.count === 0) return { ok: false };

  const balanceAfter = balanceBefore.minus(amount);
  const transaction = await tx.walletTransaction.create({
    data: {
      walletId: params.walletId,
      type: params.type,
      amount: amount.negated().toFixed(2),
      balanceBefore: balanceBefore.toFixed(2),
      balanceAfter: balanceAfter.toFixed(2),
      description: params.description,
      investmentId: params.refs?.investmentId,
      depositId: params.refs?.depositId,
      withdrawalId: params.refs?.withdrawalId,
      referralBonusId: params.refs?.referralBonusId,
      distributionLogId: params.refs?.distributionLogId,
      createdById: params.createdById,
    },
  });
  return { ok: true, transaction };
}

// Locks funds for a pending withdrawal request (balance -> lockedBalance)
// and records the ledger entry for it atomically (FR-060).
export async function lockFundsAndRecord(
  tx: Tx,
  params: { walletId: string; amount: Decimal.Value; withdrawalId: string },
): Promise<{ ok: true } | { ok: false }> {
  const amount = new Decimal(params.amount);
  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: params.walletId } });
  const balanceBefore = new Decimal(wallet.balance.toString());

  const updateResult = await tx.wallet.updateMany({
    where: { id: params.walletId, balance: { gte: amount.toFixed(2) } },
    data: { balance: { decrement: amount.toFixed(2) }, lockedBalance: { increment: amount.toFixed(2) } },
  });
  if (updateResult.count === 0) return { ok: false };

  const balanceAfter = balanceBefore.minus(amount);
  await tx.walletTransaction.create({
    data: {
      walletId: params.walletId,
      type: TransactionType.WITHDRAWAL,
      status: 'PENDING',
      amount: amount.negated().toFixed(2),
      balanceBefore: balanceBefore.toFixed(2),
      balanceAfter: balanceAfter.toFixed(2),
      withdrawalId: params.withdrawalId,
      description: 'Withdrawal requested — funds locked pending admin review',
    },
  });
  return { ok: true };
}

// Withdrawal rejected -> unlock back to spendable balance. The ledger stays
// append-only (Phase 3 §1): the original PENDING entry is marked REVERSED
// and a new compensating entry records the credit back, rather than
// mutating the original entry's amount in place.
export async function unlockFundsAndReverse(
  tx: Tx,
  params: { walletId: string; amount: Decimal.Value; withdrawalId: string },
) {
  const amount = new Decimal(params.amount);
  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: params.walletId } });
  const balanceBefore = new Decimal(wallet.balance.toString());

  await tx.wallet.update({
    where: { id: params.walletId },
    data: { lockedBalance: { decrement: amount.toFixed(2) }, balance: { increment: amount.toFixed(2) } },
  });

  await tx.walletTransaction.updateMany({
    where: { withdrawalId: params.withdrawalId, type: TransactionType.WITHDRAWAL, status: 'PENDING' },
    data: { status: 'REVERSED' },
  });

  const balanceAfter = balanceBefore.plus(amount);
  await tx.walletTransaction.create({
    data: {
      walletId: params.walletId,
      type: TransactionType.REFUND,
      status: 'COMPLETED',
      amount: amount.toFixed(2),
      balanceBefore: balanceBefore.toFixed(2),
      balanceAfter: balanceAfter.toFixed(2),
      withdrawalId: params.withdrawalId,
      description: 'Withdrawal rejected — funds unlocked back to spendable balance',
    },
  });
}

// Withdrawal marked paid -> the locked funds leave the platform entirely.
// The original locking entry simply transitions to COMPLETED; no new
// ledger row is needed since it already recorded the money movement now
// being finalized.
export async function releaseLockedFundsAndComplete(
  tx: Tx,
  params: { walletId: string; amount: Decimal.Value; withdrawalId: string },
) {
  const amount = new Decimal(params.amount);
  await tx.wallet.update({ where: { id: params.walletId }, data: { lockedBalance: { decrement: amount.toFixed(2) } } });
  await tx.walletTransaction.updateMany({
    where: { withdrawalId: params.withdrawalId, type: TransactionType.WITHDRAWAL, status: 'PENDING' },
    data: { status: 'COMPLETED' },
  });
}
