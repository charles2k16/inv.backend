import * as depositsService from './service.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const depositsResolvers = {
  Query: {
    myDeposits: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      prisma.deposit.findMany({ where: { userId: ctx.user!.id }, orderBy: { createdAt: 'desc' } }),
    deposits: (_: unknown, { status }: any) =>
      prisma.deposit.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' } }),
  },
  Mutation: {
    approveDeposit: (_: unknown, { depositId }: any, ctx: GraphQLContext) =>
      depositsService.approveDeposit(ctx.admin!.id, depositId),
    rejectDeposit: (_: unknown, { depositId, reason }: any, ctx: GraphQLContext) =>
      depositsService.rejectDeposit(ctx.admin!.id, depositId, reason),
  },
};
