export const referralsTypeDefs = /* GraphQL */ `
  type ReferredUserSummary {
    firstName: String!
    lastInitial: String!
    joinedAt: DateTime!
  }

  type ReferralBonusSummary {
    amount: Decimal!
    status: String!
    paidAt: DateTime
  }

  type ReferralSummary {
    id: ID!
    referredUser: ReferredUserSummary!
    status: String!
    bonus: ReferralBonusSummary
    createdAt: DateTime!
  }

  type ReferralDashboard {
    referralCode: String!
    referralLink: String!
    totalReferrals: Int!
    pendingReferrals: Int!
    successfulReferrals: Int!
    totalReferralEarnings: Decimal!
    withdrawnReferralEarnings: Decimal!
    availableReferralEarnings: Decimal!
  }

  extend type Query {
    myReferralDashboard: ReferralDashboard! @auth(requires: ["investor"])
    myReferrals: [ReferralSummary!]! @auth(requires: ["investor"])
    adminReferrals: [AdminReferral!]! @auth(requires: ["users:view"])
  }

  type AdminReferral {
    id: ID!
    referralCodeUsed: String!
    createdAt: DateTime!
    referrer: User!
    referredUser: User!
    bonus: AdminReferralBonus
  }

  type AdminReferralBonus {
    id: ID!
    amount: Decimal!
    percentageApplied: Decimal!
    status: String!
    paidAt: DateTime
  }

  type VoidReferralBonusPayload {
    success: Boolean!
    errors: [UserError!]!
  }

  extend type Mutation {
    voidReferralBonus(bonusId: ID!, reason: String!): VoidReferralBonusPayload! @auth(requires: ["wallets:adjust"])
  }
`;
