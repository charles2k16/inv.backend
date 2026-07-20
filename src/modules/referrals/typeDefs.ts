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
  }
`;
