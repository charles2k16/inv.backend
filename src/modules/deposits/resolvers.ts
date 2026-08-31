import * as depositsService from './service.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const depositsResolvers = {
  Query: {
    myDeposits: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      prisma.deposit.findMany({ where: { userId: ctx.user!.id }, orderBy: { createdAt: 'desc' } }),
    deposits: (_: unknown, { status }: any) =>
      prisma.deposit.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 200 }),
  },
  Mutation: {
    approveDeposit: (_: unknown, { depositId }: any, ctx: GraphQLContext) =>
      depositsService.approveDeposit(ctx.admin!.id, depositId),
    rejectDeposit: (_: unknown, { depositId, reason }: any, ctx: GraphQLContext) =>
      depositsService.rejectDeposit(ctx.admin!.id, depositId, reason),
  },
  Deposit: {
    user: (parent: { userId: string; user?: unknown }, _: unknown, ctx: GraphQLContext) =>
      parent.user ?? ctx.loaders.userById.load(parent.userId),
    investment: (parent: { investmentId?: string | null; investment?: unknown }, _: unknown, ctx: GraphQLContext) => {
      if (parent.investment) return parent.investment;
      if (!parent.investmentId) return null;
      return ctx.loaders.investmentById.load(parent.investmentId);
    },
  },
};
