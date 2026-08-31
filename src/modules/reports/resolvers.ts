import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const reportsResolvers = {
  Query: {
    reports: () => prisma.report.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
  },
  Mutation: {
    generateReport: async (_: unknown, { input }: any, ctx: GraphQLContext) => {
      // Stub artifact URL — real object-storage upload comes later.
      const fileUrl = `reports/${input.type.toLowerCase()}-${Date.now()}.${String(input.format).toLowerCase()}`;
      const report = await prisma.report.create({
        data: {
          type: input.type,
          format: input.format,
          periodStart: new Date(input.periodStart),
          periodEnd: new Date(input.periodEnd),
          fileUrl,
          generatedById: ctx.admin!.id,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'report.generate',
          entityType: 'Report',
          entityId: report.id,
          afterState: { type: report.type, format: report.format, fileUrl },
        },
      });
      return { success: true, report, errors: [] as UserError[] };
    },
  },
};
