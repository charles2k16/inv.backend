import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const fraudResolvers = {
  Query: {
    fraudFlags: (_: unknown, { status }: any) =>
      prisma.fraudFlag.findMany({
        where: status ? { status } : {},
        include: { user: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
  },
  Mutation: {
    reviewFraudFlag: async (_: unknown, { flagId, status }: any, ctx: GraphQLContext) => {
      if (!['DISMISSED', 'CONFIRMED', 'REVIEWING'].includes(status)) {
        return { success: false, flag: null, errors: [{ code: 'INVALID', message: 'Invalid review status.' }] };
      }
      const flag = await prisma.fraudFlag.update({
        where: { id: flagId },
        data: {
          status,
          reviewedById: ctx.admin!.id,
          resolvedAt: status === 'DISMISSED' || status === 'CONFIRMED' ? new Date() : null,
        },
        include: { user: true },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'fraud.review',
          entityType: 'FraudFlag',
          entityId: flagId,
          afterState: { status },
        },
      });
      return { success: true, flag, errors: [] as UserError[] };
    },
  },
  FraudFlag: {
    user: (parent: any, _: unknown, ctx: GraphQLContext) =>
      parent.user ?? ctx.loaders.userById.load(parent.userId),
  },
};
