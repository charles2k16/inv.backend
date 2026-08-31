import argon2 from 'argon2';
import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

const adminInclude = { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } };

export const rbacResolvers = {
  Query: {
    adminAccounts: () =>
      prisma.adminAccount.findMany({
        include: adminInclude,
        orderBy: { createdAt: 'desc' },
      }),
    roles: () =>
      prisma.role.findMany({
        include: { permissions: { include: { permission: true } } },
        orderBy: { name: 'asc' },
      }),
  },
  Mutation: {
    inviteAdmin: async (_: unknown, { input }: any, ctx: GraphQLContext) => {
      const existing = await prisma.adminAccount.findUnique({ where: { email: input.email } });
      if (existing) {
        return { success: false, admin: null, errors: [{ field: 'email', code: 'TAKEN', message: 'Email already in use.' }] };
      }
      const passwordHash = await argon2.hash(input.temporaryPassword, { type: argon2.argon2id });
      const admin = await prisma.$transaction(async (tx) => {
        const created = await tx.adminAccount.create({
          data: {
            firstName: input.firstName,
            lastName: input.lastName,
            email: input.email,
            passwordHash,
          },
          include: adminInclude,
        });
        for (const roleId of input.roleIds ?? []) {
          await tx.adminRole.create({ data: { adminId: created.id, roleId } });
        }
        await tx.auditLog.create({
          data: {
            actorId: ctx.admin!.id,
            action: 'admin.invite',
            entityType: 'AdminAccount',
            entityId: created.id,
            afterState: { email: created.email, roleIds: input.roleIds },
          },
        });
        return tx.adminAccount.findUniqueOrThrow({ where: { id: created.id }, include: adminInclude });
      });
      return { success: true, admin, errors: [] as UserError[] };
    },
    suspendAdmin: async (_: unknown, { adminId }: any, ctx: GraphQLContext) => {
      if (adminId === ctx.admin!.id) {
        return { success: false, errors: [{ code: 'SELF', message: 'Cannot suspend your own account.' }] };
      }
      await prisma.adminAccount.update({ where: { id: adminId }, data: { status: 'SUSPENDED' } });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'admin.suspend',
          entityType: 'AdminAccount',
          entityId: adminId,
          afterState: { status: 'SUSPENDED' },
        },
      });
      return { success: true, errors: [] as UserError[] };
    },
    activateAdmin: async (_: unknown, { adminId }: any, ctx: GraphQLContext) => {
      await prisma.adminAccount.update({ where: { id: adminId }, data: { status: 'ACTIVE' } });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'admin.activate',
          entityType: 'AdminAccount',
          entityId: adminId,
          afterState: { status: 'ACTIVE' },
        },
      });
      return { success: true, errors: [] as UserError[] };
    },
    setAdminRoles: async (_: unknown, { adminId, roleIds }: any, ctx: GraphQLContext) => {
      await prisma.$transaction(async (tx) => {
        await tx.adminRole.deleteMany({ where: { adminId } });
        for (const roleId of roleIds ?? []) {
          await tx.adminRole.create({ data: { adminId, roleId } });
        }
        await tx.auditLog.create({
          data: {
            actorId: ctx.admin!.id,
            action: 'admin.set_roles',
            entityType: 'AdminAccount',
            entityId: adminId,
            afterState: { roleIds },
          },
        });
      });
      return { success: true, errors: [] as UserError[] };
    },
  },
  AdminAccountListItem: {
    roles: (admin: any) => (admin.roles ?? []).map((ar: any) => ('role' in ar && ar.role ? ar.role : ar)),
  },
};
