import * as usersService from './service.js';
import type { GraphQLContext } from '../../graphql/context.js';
import { prisma } from '../../lib/prisma.js';

export const usersResolvers = {
  Query: {
    users: (_: unknown, { filter, first, after }: any) =>
      usersService.listUsers({ ...(filter ?? {}), first, after }),
    user: (_: unknown, { id }: any) => usersService.getUser(id),
  },
  Mutation: {
    suspendUser: (_: unknown, { userId, reason }: any, ctx: GraphQLContext) =>
      usersService.suspendUser(ctx.admin!.id, userId, reason),
    activateUser: (_: unknown, { userId }: any, ctx: GraphQLContext) =>
      usersService.activateUser(ctx.admin!.id, userId),
    banUser: (_: unknown, { userId, reason }: any, ctx: GraphQLContext) =>
      usersService.banUser(ctx.admin!.id, userId, reason),
    resetUserPassword: (_: unknown, { userId }: any, ctx: GraphQLContext) =>
      usersService.resetUserPassword(ctx.admin!.id, userId),
    adjustUserBalance: (_: unknown, { input }: any, ctx: GraphQLContext) =>
      usersService.adjustUserBalance(ctx.admin!.id, input),
  },
  User: {
    wallets: (parent: { id: string; wallets?: unknown[] }) =>
      parent.wallets ?? prisma.wallet.findMany({ where: { userId: parent.id } }),
    investments: (parent: { id: string; investments?: unknown[] }) =>
      parent.investments ??
      prisma.investment.findMany({
        where: { userId: parent.id },
        include: { plan: { include: { category: true } } },
        orderBy: { createdAt: 'desc' },
      }),
  },
};
