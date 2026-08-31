import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

const ticketInclude = {
  user: true,
  assignedTo: true,
  messages: { orderBy: { createdAt: 'asc' as const } },
};

export const supportResolvers = {
  Query: {
    supportTickets: (_: unknown, { status }: any) =>
      prisma.supportTicket.findMany({
        where: status ? { status } : {},
        include: ticketInclude,
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    supportTicket: (_: unknown, { id }: any) =>
      prisma.supportTicket.findUnique({ where: { id }, include: ticketInclude }),
  },
  Mutation: {
    assignSupportTicket: async (_: unknown, { ticketId, adminId }: any, ctx: GraphQLContext) => {
      const assigneeId = adminId ?? ctx.admin!.id;
      const ticket = await prisma.supportTicket.update({
        where: { id: ticketId },
        data: { assignedToId: assigneeId, status: 'IN_PROGRESS' },
        include: ticketInclude,
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'support.assign',
          entityType: 'SupportTicket',
          entityId: ticketId,
          afterState: { assignedToId: assigneeId },
        },
      });
      return { success: true, ticket, errors: [] as UserError[] };
    },
    replySupportTicket: async (_: unknown, { ticketId, body }: any, ctx: GraphQLContext) => {
      const ticket = await prisma.$transaction(async (tx) => {
        await tx.ticketMessage.create({
          data: {
            ticketId,
            authorType: 'ADMIN',
            authorId: ctx.admin!.id,
            body,
            attachmentUrls: [],
          },
        });
        return tx.supportTicket.update({
          where: { id: ticketId },
          data: { status: 'IN_PROGRESS' },
          include: ticketInclude,
        });
      });
      return { success: true, ticket, errors: [] as UserError[] };
    },
    closeSupportTicket: async (_: unknown, { ticketId }: any, ctx: GraphQLContext) => {
      const ticket = await prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: 'CLOSED', closedAt: new Date() },
        include: ticketInclude,
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'support.close',
          entityType: 'SupportTicket',
          entityId: ticketId,
          afterState: { status: 'CLOSED' },
        },
      });
      return { success: true, ticket, errors: [] as UserError[] };
    },
  },
};
