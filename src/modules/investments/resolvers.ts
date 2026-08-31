import * as investmentsService from './service.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';
import { AppError } from '../../errors/AppError.js';

export const investmentsResolvers = {
  Query: {
    investmentCategories: () => prisma.investmentCategory.findMany({ where: { isActive: true } }),
    agricultureSectors: () => prisma.agricultureSector.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    investmentPlans: (_: unknown, { categoryType }: any) =>
      prisma.investmentPlan.findMany({
        where: { isActive: true, ...(categoryType ? { category: { type: categoryType } } : {}) },
        include: { category: true },
      }),
    investmentPlan: (_: unknown, { id }: any) =>
      prisma.investmentPlan.findUnique({ where: { id }, include: { category: true } }),
    investmentPlansAdmin: (_: unknown, { categoryType }: any) =>
      investmentsService.listPlansAdmin(categoryType),
    investments: (_: unknown, { filter, first, after }: any) =>
      investmentsService.listInvestmentsAdmin({ ...(filter ?? {}), first, after }),
    myInvestments: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      prisma.investment.findMany({ where: { userId: ctx.user!.id }, orderBy: { createdAt: 'desc' } }),
    investment: async (_: unknown, { id }: any, ctx: GraphQLContext) => {
      const investment = await prisma.investment.findUnique({ where: { id } });
      if (!investment || investment.userId !== ctx.user!.id) {
        throw new AppError('NOT_FOUND', 'Investment not found.');
      }
      return investment;
    },
  },
  Mutation: {
    createInvestment: (_: unknown, { input }: any, ctx: GraphQLContext) =>
      investmentsService.createInvestment(ctx.user!.id, input),
    createInvestmentPlan: (_: unknown, { input }: any, ctx: GraphQLContext) =>
      investmentsService.createInvestmentPlan(ctx.admin!.id, input),
    updateInvestmentPlan: (_: unknown, { id, input }: any, ctx: GraphQLContext) =>
      investmentsService.updateInvestmentPlan(ctx.admin!.id, id, input),
    pauseInvestmentPlan: (_: unknown, { id }: any, ctx: GraphQLContext) =>
      investmentsService.pauseInvestmentPlan(ctx.admin!.id, id),
    deleteInvestmentPlan: (_: unknown, { id }: any, ctx: GraphQLContext) =>
      investmentsService.deleteInvestmentPlan(ctx.admin!.id, id),
  },
  Investment: {
    plan: (parent: any, _: unknown, ctx: GraphQLContext) =>
      parent.plan ?? ctx.loaders.investmentPlanById.load(parent.planId),
    user: (parent: any, _: unknown, ctx: GraphQLContext) =>
      parent.user ?? ctx.loaders.userById.load(parent.userId),
  },
  InvestmentPlan: {
    category: (parent: any, _: unknown, ctx: GraphQLContext) =>
      parent.category ?? ctx.loaders.investmentCategoryById.load(parent.categoryId),
  },
};
