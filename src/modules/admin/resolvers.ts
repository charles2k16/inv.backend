import * as adminService from './service.js';
import { AppError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const adminResolvers = {
  Query: {
    adminMe: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      if (!ctx.admin) throw new AppError('UNAUTHENTICATED', 'Not authenticated.');
      return adminService.getAdminMe(ctx.admin.id);
    },
    adminDashboardStats: () => adminService.getDashboardStats(),
    auditLogs: (_: unknown, { filter, first, after }: any) =>
      adminService.listAuditLogs({ ...(filter ?? {}), first, after }),
  },
  Mutation: {
    adminLogout: (_: unknown, { refreshToken }: any, ctx: GraphQLContext) =>
      adminService.adminLogout(ctx.admin!.id, refreshToken),
  },
  AuditLog: {
    actor: (parent: { actor?: unknown; actorId: string }) => parent.actor,
  },
};
