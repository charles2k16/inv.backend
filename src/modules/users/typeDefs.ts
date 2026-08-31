export const usersTypeDefs = /* GraphQL */ `
  input UserFilter {
    search: String
    status: UserStatus
    kycStatus: KycStatus
  }

  input AdjustBalanceInput {
    userId: ID!
    walletType: WalletType!
    amount: Decimal!
    reason: String!
  }

  type ResetUserPasswordPayload {
    success: Boolean!
    temporaryPassword: String
    errors: [UserError!]!
  }

  type AdjustBalancePayload {
    success: Boolean!
    wallet: Wallet
    errors: [UserError!]!
  }

  type UserActionPayload {
    success: Boolean!
    errors: [UserError!]!
  }

  extend type User {
    wallets: [Wallet!]!
    investments: [Investment!]!
  }

  extend type Query {
    users(filter: UserFilter, first: Int, after: ID): [User!]! @auth(requires: ["users:view"])
    user(id: ID!): User @auth(requires: ["users:view"])
  }

  extend type Mutation {
    suspendUser(userId: ID!, reason: String!): UserActionPayload! @auth(requires: ["users:manage"])
    activateUser(userId: ID!): UserActionPayload! @auth(requires: ["users:manage"])
    banUser(userId: ID!, reason: String!): UserActionPayload! @auth(requires: ["users:manage"])
    resetUserPassword(userId: ID!): ResetUserPasswordPayload! @auth(requires: ["users:manage"])
    adjustUserBalance(input: AdjustBalanceInput!): AdjustBalancePayload! @auth(requires: ["wallets:adjust"])
  }
`;
