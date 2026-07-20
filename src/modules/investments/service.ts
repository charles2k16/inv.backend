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
