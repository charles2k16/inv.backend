import * as investmentsService from './service.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';
import { AppError } from '../../errors/AppError.js';

export const investmentsResolvers = {
  Query: {
    investmentCategories: () => prisma.investmentCategory.findMany({ where: { isActive: true } }),
    investmentPlans: (_: unknown, { categoryType }: any) =>
      prisma.investmentPlan.findMany({
        where: { isActive: true, ...(categoryType ? { category: { type: categoryType } } : {}) },
        include: { category: true },
      }),
    investmentPlan: (_: unknown, { id }: any) =>
      prisma.investmentPlan.findUnique({ where: { id }, include: { category: true } }),
    myInvestments: (_: unknown, __: unknown, ctx: GraphQLContext) =>
      prisma.investment.findMany({ where: { userId: ctx.user!.id }, orderBy: { createdAt: 'desc' } }),
    investment: async (_: unknown, { id }: any, ctx: GraphQLContext) => {
      const investment = await prisma.investment.findUnique({ where: { id } });
      // Deliberate NOT_FOUND (not FORBIDDEN) for a row that exists but isn't
      // the caller's — see Phase 4 §2.3 on avoiding ID-enumeration leakage.
      if (!investment || investment.userId !== ctx.user!.id) {
        throw new AppError('NOT_FOUND', 'Investment not found.');
      }
      return investment;
    },
  },
  Mutation: {
    createInvestment: (_: unknown, { input }: any, ctx: GraphQLContext) =>
      investmentsService.createInvestment(ctx.user!.id, input),
  },
  Investment: {
    plan: (parent: any, _: unknown, ctx: GraphQLContext) => ctx.loaders.investmentPlanById.load(parent.planId),
  },
  InvestmentPlan: {
    category: (parent: any, _: unknown, ctx: GraphQLContext) =>
      parent.category ?? ctx.loaders.investmentCategoryById.load(parent.categoryId),
  },
};
