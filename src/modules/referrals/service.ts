import { randomBytes } from 'crypto';
import type { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../lib/env.js';
import { creditWallet } from '../wallets/service.js';

type Tx = Prisma.TransactionClient;

// No ambiguous characters (0/O, 1/I) — these codes get typed/read aloud.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function generateReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode(8);
    const existing = await prisma.user.findUnique({ where: { referralCode: code } });
    if (!existing) return code;
  }
  throw new Error('Could not generate a unique referral code after several attempts.');
}

function randomCode(length: number): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[bytes[i] % ALPHABET.length];
  return code;
}

export async function recordReferral(
  tx: Tx,
  params: { referrerId: string; referredUserId: string; referralCodeUsed: string },
) {
  return tx.referral.create({ data: params });
}

// Called from deposit approval. Pays out only if:
//   (a) this user was referred by someone, AND
//   (b) that referral has never yet produced a bonus.
// This is the "pays once, on first approved investment only" rule
// confirmed in Phase 1 — enforced here in application logic, and
// structurally at the database level via the UNIQUE constraint on
// referral_bonuses.referral_id (Phase 3 §4), so even a concurrent double-
// call can't double-pay: the second INSERT would violate the constraint.
export async function maybeCreditReferralBonus(
  tx: Tx,
  referredUserId: string,
  investmentId: string,
  investmentAmount: string,
) {
  const referral = await tx.referral.findUnique({ where: { referredUserId }, include: { bonus: true } });
  if (!referral || referral.bonus) return null;

  const setting = await tx.setting.findUnique({ where: { key: 'referral_bonus_percent_default' } });
  const percent = new Decimal((setting?.value as number | undefined) ?? env.REFERRAL_BONUS_PERCENT_DEFAULT);
  const amount = new Decimal(investmentAmount).mul(percent).div(100);

  const bonus = await tx.referralBonus.create({
    data: {
      referralId: referral.id,
      referrerId: referral.referrerId,
      investmentId,
      amount: amount.toFixed(2),
      percentageApplied: percent.toFixed(2),
      status: 'PAID',
      paidAt: new Date(),
    },
  });

  const referrerWallet = await tx.wallet.findUniqueOrThrow({
    where: { userId_type: { userId: referral.referrerId, type: 'REFERRAL' } },
  });
  await creditWallet(tx, {
    walletId: referrerWallet.id,
    amount: amount.toFixed(2),
    type: 'REFERRAL_BONUS',
    description: "Referral bonus — referred user's first approved investment",
    refs: { referralBonusId: bonus.id, investmentId },
  });

  return bonus;
}
