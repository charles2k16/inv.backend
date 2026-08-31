import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';
import { debitWallet } from '../wallets/service.js';
import type { UserError } from '../../errors/AppError.js';

export const referralsResolvers = {
  Query: {
    myReferralDashboard: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const userId = ctx.user!.id;
      const [user, referrals, referralWallet, withdrawnAgg] = await Promise.all([
        prisma.user.findUniqueOrThrow({ where: { id: userId } }),
        prisma.referral.findMany({ where: { referrerId: userId }, include: { bonus: true } }),
        prisma.wallet.findUnique({ where: { userId_type: { userId, type: 'REFERRAL' } } }),
        prisma.walletTransaction.aggregate({
          where: { wallet: { userId, type: 'REFERRAL' }, type: 'WITHDRAWAL' },
          _sum: { amount: true },
        }),
      ]);

      const successful = referrals.filter((r) => r.bonus).length;
      const totalEarnings = referrals.reduce(
        (sum, r) => (r.bonus ? sum.plus(new Decimal(r.bonus.amount.toString())) : sum),
        new Decimal(0),
      );
      const withdrawn = new Decimal(withdrawnAgg._sum.amount?.toString() ?? 0).abs();

      return {
        referralCode: user.referralCode,
        referralLink: `https://app.ferrow.example/r/${user.referralCode}`,
        totalReferrals: referrals.length,
        pendingReferrals: referrals.length - successful,
        successfulReferrals: successful,
        totalReferralEarnings: totalEarnings.toFixed(2),
        withdrawnReferralEarnings: withdrawn.toFixed(2),
        availableReferralEarnings: (referralWallet ? new Decimal(referralWallet.balance.toString()) : new Decimal(0)).toFixed(2),
      };
    },
    myReferrals: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const referrals = await prisma.referral.findMany({
        where: { referrerId: ctx.user!.id },
        include: { referredUser: true, bonus: true },
        orderBy: { createdAt: 'desc' },
      });
      return referrals.map((r) => ({
        id: r.id,
        referredUser: {
          firstName: r.referredUser.firstName,
          lastInitial: r.referredUser.lastName.charAt(0),
          joinedAt: r.referredUser.createdAt,
        },
        status: r.bonus ? 'SUCCESSFUL' : 'PENDING',
        bonus: r.bonus,
        createdAt: r.createdAt,
      }));
    },
    adminReferrals: () =>
      prisma.referral.findMany({
        include: { referrer: true, referredUser: true, bonus: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
  },
  Mutation: {
    voidReferralBonus: async (_: unknown, { bonusId, reason }: any, ctx: GraphQLContext) => {
      const bonus = await prisma.referralBonus.findUnique({ where: { id: bonusId } });
      if (!bonus) {
        return { success: false as const, errors: [{ code: 'NOT_FOUND', message: 'Bonus not found.' }] };
      }
      if (bonus.status === 'VOID') {
        return { success: false as const, errors: [{ code: 'ALREADY_VOIDED', message: 'Bonus already voided.' }] };
      }

      try {
        await prisma.$transaction(async (tx) => {
          const wallet = await tx.wallet.findUniqueOrThrow({
            where: { userId_type: { userId: bonus.referrerId, type: 'REFERRAL' } },
          });
          const debit = await debitWallet(tx, {
            walletId: wallet.id,
            amount: bonus.amount.toString(),
            type: 'ADJUSTMENT',
            description: `Voided referral bonus: ${reason}`,
            refs: { referralBonusId: bonus.id },
            createdById: ctx.admin!.id,
          });
          if (!debit.ok) throw new Error('INSUFFICIENT_FUNDS');

          await tx.referralBonus.update({ where: { id: bonusId }, data: { status: 'VOID' } });
          await tx.auditLog.create({
            data: {
              actorId: ctx.admin!.id,
              action: 'referral_bonus.void',
              entityType: 'ReferralBonus',
              entityId: bonusId,
              beforeState: { status: bonus.status, amount: bonus.amount.toString() },
              afterState: { status: 'VOID', reason },
            },
          });
        });
        return { success: true as const, errors: [] as UserError[] };
      } catch (e: any) {
        if (e?.message === 'INSUFFICIENT_FUNDS') {
          return {
            success: false as const,
            errors: [{ code: 'INSUFFICIENT_FUNDS', message: 'Referrer wallet cannot cover the void debit.' }],
          };
        }
        throw e;
      }
    },
  },
};
