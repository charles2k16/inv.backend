import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const notificationsResolvers = {
  Query: {
    adminNotifications: async () => {
      const rows = await prisma.notification.findMany({
        where: { isBroadcast: true },
        include: { _count: { select: { recipients: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((n) => ({ ...n, recipientCount: n._count.recipients }));
    },
  },
  Mutation: {
    broadcastNotification: async (_: unknown, { title, body, category }: any, ctx: GraphQLContext) => {
      const users = await prisma.user.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
      const notification = await prisma.$transaction(async (tx) => {
        const created = await tx.notification.create({
          data: { title, body, category, isBroadcast: true },
        });
        if (users.length) {
          await tx.notificationRecipient.createMany({
            data: users.map((u) => ({ notificationId: created.id, userId: u.id })),
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: ctx.admin!.id,
            action: 'notification.broadcast',
            entityType: 'Notification',
            entityId: created.id,
            afterState: { title, recipientCount: users.length },
          },
        });
        return created;
      });
      return {
        success: true,
        notification: { ...notification, recipientCount: users.length },
        errors: [] as UserError[],
      };
    },
  },
};
