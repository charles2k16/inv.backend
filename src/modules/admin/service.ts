import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { hashRefreshToken } from '../auth/jwt.js';
import type { UserError } from '../../errors/AppError.js';

export async function getAdminMe(adminId: string) {
  return prisma.adminAccount.findUniqueOrThrow({
    where: { id: adminId },
    include: {
      roles: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
        },
      },
    },
  });
}

export async function getDashboardStats() {
  const [
    totalUsers,
    activeUsers,
    totalActiveInvestments,
    investedAgg,
    pendingDepositsCount,
    pendingWithdrawalsCount,
    pendingKycCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: 'ACTIVE' } }),
    prisma.investment.count({ where: { status: 'ACTIVE' } }),
    prisma.investment.aggregate({
      where: { status: { in: ['ACTIVE', 'COMPLETED'] } },
      _sum: { amount: true },
    }),
    prisma.deposit.count({ where: { status: 'PENDING' } }),
    prisma.withdrawal.count({ where: { status: 'PENDING' } }),
    prisma.kycDocument.count({ where: { status: 'PENDING' } }),
  ]);

  return {
    totalUsers,
    activeUsers,
    totalActiveInvestments,
    totalInvestedAmount: investedAgg._sum.amount?.toString() ?? '0',
    pendingDepositsCount,
    pendingWithdrawalsCount,
    pendingKycCount,
  };
}

export async function listAuditLogs(filter?: {
  action?: string;
  entityType?: string;
  actorId?: string;
  first?: number;
  after?: string;
}) {
  const take = Math.min(filter?.first ?? 200, 500);
  return prisma.auditLog.findMany({
    where: {
      ...(filter?.action ? { action: filter.action } : {}),
      ...(filter?.entityType ? { entityType: filter.entityType } : {}),
      ...(filter?.actorId ? { actorId: filter.actorId } : {}),
    },
    include: { actor: true },
    orderBy: { createdAt: 'desc' },
    ...(filter?.after ? { cursor: { id: filter.after }, skip: 1 } : {}),
    take,
  });
}

export async function adminLogout(adminId: string, rawRefreshToken?: string | null) {
  if (rawRefreshToken) {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await redis.del(`admin-refresh:${tokenHash}`);
  }
  return { success: true as const, errors: [] as UserError[] };
}
