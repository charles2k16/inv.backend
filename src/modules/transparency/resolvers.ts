import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const transparencyResolvers = {
  Query: {
    transparencyPosts: () =>
      prisma.transparencyPost.findMany({
        include: { category: true },
        orderBy: { publishedAt: 'desc' },
        take: 100,
      }),
  },
  Mutation: {
    createTransparencyPost: async (_: unknown, { input }: any, ctx: GraphQLContext) => {
      const post = await prisma.transparencyPost.create({
        data: {
          title: input.title,
          body: input.body,
          postType: input.postType,
          categoryId: input.categoryId ?? null,
          mediaUrls: input.mediaUrls ?? [],
          publishedById: ctx.admin!.id,
        },
        include: { category: true },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'transparency.publish',
          entityType: 'TransparencyPost',
          entityId: post.id,
          afterState: { title: post.title, postType: post.postType },
        },
      });
      return { success: true, post, errors: [] as UserError[] };
    },
    deleteTransparencyPost: async (_: unknown, { id }: any, ctx: GraphQLContext) => {
      await prisma.transparencyPost.delete({ where: { id } });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.admin!.id,
          action: 'transparency.delete',
          entityType: 'TransparencyPost',
          entityId: id,
        },
      });
      return { success: true, errors: [] as UserError[] };
    },
  },
};
