import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const catalogResolvers = {
  Query: {
    agricultureSectorsAdmin: () =>
      prisma.agricultureSector.findMany({
        include: { updates: { orderBy: { publishedAt: 'desc' } } },
        orderBy: { name: 'asc' },
      }),
  },
  Mutation: {
    createAgricultureSector: async (_: unknown, { input }: any, ctx: GraphQLContext) => {
      const sector = await prisma.agricultureSector.create({
        data: {
          categoryId: input.categoryId,
          name: input.name,
          slug: input.slug,
          description: input.description,
          expectedDurationDays: input.expectedDurationDays,
          images: input.images ?? [],
          videos: input.videos ?? [],
        },
        include: { updates: true },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'agriculture_sector.create',
          entityType: 'AgricultureSector',
          entityId: sector.id,
          afterState: { name: sector.name, slug: sector.slug },
        },
      });
      return { success: true, sector, errors: [] as UserError[] };
    },
    setAgricultureSectorActive: async (_: unknown, { id, isActive }: any, ctx: GraphQLContext) => {
      await prisma.agricultureSector.update({ where: { id }, data: { isActive } });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'agriculture_sector.set_active',
          entityType: 'AgricultureSector',
          entityId: id,
          afterState: { isActive },
        },
      });
      return { success: true, errors: [] as UserError[] };
    },
    createAgricultureSectorUpdate: async (_: unknown, { input }: any, ctx: GraphQLContext) => {
      const update = await prisma.agricultureSectorUpdate.create({
        data: {
          sectorId: input.sectorId,
          title: input.title,
          body: input.body,
          images: input.images ?? [],
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'agriculture_sector.update_publish',
          entityType: 'AgricultureSectorUpdate',
          entityId: update.id,
          afterState: { title: update.title, sectorId: input.sectorId },
        },
      });
      return { success: true, update, errors: [] as UserError[] };
    },
  },
};
