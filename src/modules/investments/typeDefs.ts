export const investmentsTypeDefs = /* GraphQL */ `
  enum InvestmentCategoryType { FOREX CRYPTO AGRICULTURE }
  enum DistributionFrequency { DAILY WEEKLY MONTHLY END_OF_TERM }
  enum InvestmentStatus { PENDING_PAYMENT PENDING_APPROVAL ACTIVE COMPLETED REJECTED CANCELLED }
  enum RiskLevel { LOW MEDIUM HIGH }
  enum PaymentProviderCode { MTN_MOMO VODAFONE_CASH AIRTELTIGO_MONEY PAYSTACK FLUTTERWAVE MANUAL }

  type InvestmentCategory {
    id: ID!
    type: InvestmentCategoryType!
    name: String!
    description: String!
    isActive: Boolean!
  }

  type InvestmentPlan {
    id: ID!
    category: InvestmentCategory!
    name: String!
    description: String!
    minAmount: Decimal!
    maxAmount: Decimal!
    stepAmount: Decimal!
    durationDays: Int!
    monthlyReturnPercent: Decimal!
    supportedFrequencies: [DistributionFrequency!]!
    riskLevel: RiskLevel!
    isActive: Boolean!
  }

  type Investment {
    id: ID!
    plan: InvestmentPlan!
    amount: Decimal!
    distributionFrequency: DistributionFrequency!
    status: InvestmentStatus!
    projectedMonthlyReturnPercent: Decimal!
    projectedEarnings: Decimal!
    actualEarningsToDate: Decimal!
    riskLevel: RiskLevel!
    startDate: DateTime
    endDate: DateTime
    createdAt: DateTime!
  }

  input CreateInvestmentInput {
    planId: ID!
    amount: Decimal!
    distributionFrequency: DistributionFrequency!
    providerCode: PaymentProviderCode!
  }
  type CreateInvestmentPayload { success: Boolean! investment: Investment deposit: Deposit errors: [UserError!]! }

  extend type Query {
    investmentCategories: [InvestmentCategory!]! @auth(requires: ["public"])
    investmentPlans(categoryType: InvestmentCategoryType): [InvestmentPlan!]! @auth(requires: ["public"])
    investmentPlan(id: ID!): InvestmentPlan @auth(requires: ["public"])
    myInvestments: [Investment!]! @auth(requires: ["investor"])
    investment(id: ID!): Investment @auth(requires: ["investor"])
  }

  extend type Mutation {
    createInvestment(input: CreateInvestmentInput!): CreateInvestmentPayload! @auth(requires: ["investor"])
  }
`;
