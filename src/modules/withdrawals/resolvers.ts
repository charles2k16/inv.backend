import * as withdrawalsService from './service.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const withdrawalsResolvers = {
  Query: {
    myWithdrawals: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      prisma.withdrawal.findMany({ where: { userId: ctx.user!.id }, orderBy: { createdAt: 'desc' } }),
    withdrawals: (_: unknown, { status }: any) =>
      prisma.withdrawal.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' } }),
  },
  Mutation: {
    requestWithdrawal: (_: unknown, { input }: any, ctx: GraphQLContext) =>
      withdrawalsService.requestWithdrawal(ctx.user!.id, input),
    approveWithdrawal: (_: unknown, { withdrawalId }: any, ctx: GraphQLContext) =>
      withdrawalsService.approveWithdrawal(ctx.admin!.id, withdrawalId),
    rejectWithdrawal: (_: unknown, { withdrawalId, reason }: any, ctx: GraphQLContext) =>
      withdrawalsService.rejectWithdrawal(ctx.admin!.id, withdrawalId, reason),
    markWithdrawalPaid: (_: unknown, { withdrawalId, providerReference }: any, ctx: GraphQLContext) =>
      withdrawalsService.markWithdrawalPaid(ctx.admin!.id, withdrawalId, providerReference),
  },
};
