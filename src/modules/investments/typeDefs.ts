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

  type AgricultureSector {
    id: ID!
    categoryId: ID!
    name: String!
    slug: String!
    description: String!
    expectedDurationDays: Int!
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
    adminNotes: String
    agricultureSectorId: ID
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
    user: User!
  }

  input InvestmentFilter {
    status: InvestmentStatus
    categoryType: InvestmentCategoryType
    search: String
  }

  input CreateInvestmentPlanInput {
    categoryId: ID!
    agricultureSectorId: ID
    name: String!
    description: String!
    minAmount: Decimal!
    maxAmount: Decimal!
    stepAmount: Decimal!
    durationDays: Int!
    monthlyReturnPercent: Decimal!
    supportedFrequencies: [DistributionFrequency!]!
    riskLevel: RiskLevel!
    adminNotes: String
  }

  input UpdateInvestmentPlanInput {
    name: String
    description: String
    minAmount: Decimal
    maxAmount: Decimal
    monthlyReturnPercent: Decimal
    riskLevel: RiskLevel
    isActive: Boolean
    adminNotes: String
  }

  type InvestmentPlanPayload { success: Boolean! plan: InvestmentPlan errors: [UserError!]! }
  type SimplePlanPayload { success: Boolean! errors: [UserError!]! }

  input CreateInvestmentInput {
    planId: ID!
    amount: Decimal!
    distributionFrequency: DistributionFrequency!
    providerCode: PaymentProviderCode!
  }
  type CreateInvestmentPayload { success: Boolean! investment: Investment deposit: Deposit errors: [UserError!]! }

  extend type Query {
    investmentCategories: [InvestmentCategory!]! @auth(requires: ["public"])
    agricultureSectors: [AgricultureSector!]! @auth(requires: ["plans:view"])
    investmentPlans(categoryType: InvestmentCategoryType): [InvestmentPlan!]! @auth(requires: ["public"])
    investmentPlan(id: ID!): InvestmentPlan @auth(requires: ["public"])
    investmentPlansAdmin(categoryType: InvestmentCategoryType): [InvestmentPlan!]! @auth(requires: ["plans:view"])
    investments(filter: InvestmentFilter, first: Int, after: ID): [Investment!]! @auth(requires: ["investments:view"])
    myInvestments: [Investment!]! @auth(requires: ["investor"])
    investment(id: ID!): Investment @auth(requires: ["investor"])
  }

  extend type Mutation {
    createInvestment(input: CreateInvestmentInput!): CreateInvestmentPayload! @auth(requires: ["investor"])
    createInvestmentPlan(input: CreateInvestmentPlanInput!): InvestmentPlanPayload! @auth(requires: ["plans:edit"])
    updateInvestmentPlan(id: ID!, input: UpdateInvestmentPlanInput!): InvestmentPlanPayload! @auth(requires: ["plans:edit"])
    pauseInvestmentPlan(id: ID!): SimplePlanPayload! @auth(requires: ["plans:edit"])
    deleteInvestmentPlan(id: ID!): SimplePlanPayload! @auth(requires: ["plans:edit"])
  }
`;
