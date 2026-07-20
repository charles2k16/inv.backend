import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

type WalletTypeName = 'INVESTMENT' | 'REFERRAL' | 'WITHDRAWABLE';

function loadWallet(userId: string, type: WalletTypeName) {
  return prisma.wallet.findUniqueOrThrow({ where: { userId_type: { userId, type } } });
}

// Read-side companion to modules/wallets/service.ts (the ledger core). That
// file has no GraphQL layer of its own by design (Phase 2 §3 — `wallets` is
// a foundational module other services call directly); this is the thin
// query surface the investor app's dashboard/wallet screens need.
export const walletsResolvers = {
  Query: {
    myWallets: async (_: unknown, __: unknown, ctx: GraphQLContext) => {
      const userId = ctx.user!.id;
      const [investment, referral, withdrawable] = await Promise.all([
        loadWallet(userId, 'INVESTMENT'),
        loadWallet(userId, 'REFERRAL'),
        loadWallet(userId, 'WITHDRAWABLE'),
      ]);
      return { investment, referral, withdrawable };
    },
    myWalletTransactions: async (_: unknown, { walletType }: any, ctx: GraphQLContext) => {
      const wallets = await prisma.wallet.findMany({
        where: { userId: ctx.user!.id, ...(walletType ? { type: walletType } : {}) },
        select: { id: true },
      });
      return prisma.walletTransaction.findMany({
        where: { walletId: { in: wallets.map((w) => w.id) } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    },
  },
};
