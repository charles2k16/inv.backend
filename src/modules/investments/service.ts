import Decimal from 'decimal.js';
import { prisma } from '../../lib/prisma.js';
import type { UserError } from '../../errors/AppError.js';

type CreateInvestmentInput = {
  planId: string;
  amount: string | number;
  distributionFrequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'END_OF_TERM';
  providerCode: string;
};

export async function createInvestment(userId: string, input: CreateInvestmentInput) {
  const errors: UserError[] = [];
  const plan = await prisma.investmentPlan.findUnique({ where: { id: input.planId } });

  if (!plan || !plan.isActive) {
    return {
      success: false as const,
      investment: null,
      deposit: null,
      errors: [{ code: 'PLAN_NOT_FOUND', message: 'That investment plan is not available.' }],
    };
  }

  const amount = new Decimal(input.amount);
  const min = new Decimal(plan.minAmount.toString());
  const max = new Decimal(plan.maxAmount.toString());
  const step = new Decimal(plan.stepAmount.toString());

  // Validation rules straight from the PRD: multiples of 100 (the plan's
  // configurable step), within [min, max] for the category/plan.
  if (!amount.mod(step).eq(0)) {
    errors.push({ field: 'amount', code: 'AMOUNT_NOT_MULTIPLE_OF_STEP', message: `Amount must be a multiple of ${step.toString()}.` });
  }
  if (amount.lt(min)) {
    errors.push({ field: 'amount', code: 'AMOUNT_BELOW_PLAN_MINIMUM', message: `Minimum for this plan is ${min.toString()}.` });
  }
  if (amount.gt(max)) {
    errors.push({ field: 'amount', code: 'AMOUNT_ABOVE_PLAN_MAXIMUM', message: `Maximum for this plan is ${max.toString()}.` });
  }
  if (!plan.supportedFrequencies.includes(input.distributionFrequency as any)) {
    errors.push({
      field: 'distributionFrequency',
      code: 'FREQUENCY_NOT_SUPPORTED',
      message: 'This plan does not support that distribution frequency.',
    });
  }

  if (errors.length > 0) return { success: false as const, investment: null, deposit: null, errors };

  // PRD formula: Monthly Target Return = Investment x Monthly Return %.
  // Projected earnings here are the *total* over the plan's term — the
  // per-period (daily/weekly) breakdown is the same formula the
  // distribution scheduler will use later (Phase 1 "PROFIT DISTRIBUTION"),
  // not yet implemented as a running job in this code slice (see README).
  const monthlyReturnPercent = new Decimal(plan.monthlyReturnPercent.toString());
  const monthlyTargetReturn = amount.mul(monthlyReturnPercent).div(100);
  const termMonths = new Decimal(plan.durationDays).div(30);
  const projectedEarnings = monthlyTargetReturn.mul(termMonths);

  const { investment, deposit } = await prisma.$transaction(async (tx) => {
    const investment = await tx.investment.create({
      data: {
        userId,
        planId: plan.id,
        amount: amount.toFixed(2),
        distributionFrequency: input.distributionFrequency,
        status: 'PENDING_PAYMENT',
        projectedMonthlyReturnPercent: monthlyReturnPercent.toFixed(3),
        projectedEarnings: projectedEarnings.toFixed(2),
        riskLevel: plan.riskLevel,
      },
    });
    const deposit = await tx.deposit.create({
      data: {
        userId,
        investmentId: investment.id,
        amount: amount.toFixed(2),
        providerCode: input.providerCode as any,
        status: 'PENDING',
      },
    });
    return { investment, deposit };
  });

  return { success: true as const, investment, deposit, errors: [] as UserError[] };
}

export async function listInvestmentsAdmin(filter?: {
  status?: string;
  categoryType?: string;
  search?: string;
  first?: number;
  after?: string;
}) {
  const take = Math.min(filter?.first ?? 200, 500);
  return prisma.investment.findMany({
    where: {
      ...(filter?.status ? { status: filter.status as any } : {}),
      ...(filter?.categoryType ? { plan: { category: { type: filter.categoryType as any } } } : {}),
      ...(filter?.search
        ? {
            OR: [
              { user: { firstName: { contains: filter.search, mode: 'insensitive' } } },
              { user: { lastName: { contains: filter.search, mode: 'insensitive' } } },
              { user: { mobileNumber: { contains: filter.search } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    ...(filter?.after ? { cursor: { id: filter.after }, skip: 1 } : {}),
    take,
  });
}

export async function listPlansAdmin(categoryType?: string) {
  return prisma.investmentPlan.findMany({
    where: categoryType ? { category: { type: categoryType as any } } : {},
    include: { category: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createInvestmentPlan(adminId: string, input: any) {
  const category = await prisma.investmentCategory.findUnique({ where: { id: input.categoryId } });
  if (!category) {
    return { success: false as const, plan: null, errors: [{ code: 'NOT_FOUND', message: 'Category not found.' }] };
  }
  if (!input.supportedFrequencies?.length) {
    return {
      success: false as const,
      plan: null,
      errors: [{ field: 'supportedFrequencies', code: 'REQUIRED', message: 'Pick at least one payout frequency.' }],
    };
  }

  const plan = await prisma.$transaction(async (tx) => {
    const created = await tx.investmentPlan.create({
      data: {
        categoryId: input.categoryId,
        agricultureSectorId: input.agricultureSectorId || null,
        name: input.name,
        description: input.description,
        minAmount: String(input.minAmount),
        maxAmount: String(input.maxAmount),
        stepAmount: String(input.stepAmount ?? 100),
        durationDays: input.durationDays,
        monthlyReturnPercent: String(input.monthlyReturnPercent),
        supportedFrequencies: input.supportedFrequencies,
        riskLevel: input.riskLevel,
        adminNotes: input.adminNotes ?? null,
        createdById: adminId,
      },
      include: { category: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'plan.create',
        entityType: 'InvestmentPlan',
        entityId: created.id,
        afterState: { name: created.name, monthlyReturnPercent: created.monthlyReturnPercent.toString() },
      },
    });
    return created;
  });

  return { success: true as const, plan, errors: [] as UserError[] };
}

export async function updateInvestmentPlan(adminId: string, id: string, input: any) {
  const existing = await prisma.investmentPlan.findUnique({ where: { id } });
  if (!existing) {
    return { success: false as const, plan: null, errors: [{ code: 'NOT_FOUND', message: 'Plan not found.' }] };
  }

  const plan = await prisma.$transaction(async (tx) => {
    const updated = await tx.investmentPlan.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.minAmount !== undefined ? { minAmount: String(input.minAmount) } : {}),
        ...(input.maxAmount !== undefined ? { maxAmount: String(input.maxAmount) } : {}),
        ...(input.monthlyReturnPercent !== undefined ? { monthlyReturnPercent: String(input.monthlyReturnPercent) } : {}),
        ...(input.riskLevel !== undefined ? { riskLevel: input.riskLevel } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes } : {}),
      },
      include: { category: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'plan.update',
        entityType: 'InvestmentPlan',
        entityId: id,
        beforeState: {
          name: existing.name,
          monthlyReturnPercent: existing.monthlyReturnPercent.toString(),
          isActive: existing.isActive,
        },
        afterState: {
          name: updated.name,
          monthlyReturnPercent: updated.monthlyReturnPercent.toString(),
          isActive: updated.isActive,
        },
      },
    });
    return updated;
  });

  return { success: true as const, plan, errors: [] as UserError[] };
}

export async function pauseInvestmentPlan(adminId: string, id: string) {
  const existing = await prisma.investmentPlan.findUnique({ where: { id } });
  if (!existing) {
    return { success: false as const, errors: [{ code: 'NOT_FOUND', message: 'Plan not found.' }] };
  }
  await prisma.$transaction(async (tx) => {
    await tx.investmentPlan.update({ where: { id }, data: { isActive: false } });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'plan.pause',
        entityType: 'InvestmentPlan',
        entityId: id,
        beforeState: { isActive: true },
        afterState: { isActive: false },
      },
    });
  });
  return { success: true as const, errors: [] as UserError[] };
}

export async function deleteInvestmentPlan(adminId: string, id: string) {
  const existing = await prisma.investmentPlan.findUnique({
    where: { id },
    include: { _count: { select: { investments: true } } },
  });
  if (!existing) {
    return { success: false as const, errors: [{ code: 'NOT_FOUND', message: 'Plan not found.' }] };
  }
  if (existing._count.investments > 0) {
    return {
      success: false as const,
      errors: [{ code: 'PLAN_HAS_INVESTMENTS', message: 'Cannot delete a plan that already has investments. Pause it instead.' }],
    };
  }
  await prisma.$transaction(async (tx) => {
    await tx.investmentPlan.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: 'plan.delete',
        entityType: 'InvestmentPlan',
        entityId: id,
        beforeState: { name: existing.name },
      },
    });
  });
  return { success: true as const, errors: [] as UserError[] };
}
