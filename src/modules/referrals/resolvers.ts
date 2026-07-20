import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

// Read-side companion to service.ts (which only exposes the write-path
// helpers used during registration/deposit-approval). "lastInitial" instead
// of a referred user's full name is deliberate — see Phase 4's
// ReferredUserSummary design: a referrer never sees a referred user's full
// identity, only enough to recognise who they invited.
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
  },
};
