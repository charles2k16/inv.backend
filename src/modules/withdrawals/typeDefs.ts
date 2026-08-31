export const withdrawalsTypeDefs = /* GraphQL */ `
  enum WithdrawalStatus { PENDING APPROVED REJECTED PAID }
  enum WalletType { INVESTMENT REFERRAL WITHDRAWABLE }

  type Withdrawal {
    id: ID!
    amount: Decimal!
    momoNumber: String!
    network: String!
    accountName: String!
    status: WithdrawalStatus!
    rejectionReason: String
    paidAt: DateTime
    createdAt: DateTime!
    user: User!
  }

  input RequestWithdrawalInput {
    walletType: WalletType!
    amount: Decimal!
    momoNumber: String!
    network: String!
    accountName: String!
  }
  type RequestWithdrawalPayload { success: Boolean! withdrawal: Withdrawal errors: [UserError!]! }
  type ApproveWithdrawalPayload { success: Boolean! withdrawal: Withdrawal errors: [UserError!]! }
  type RejectWithdrawalPayload { success: Boolean! withdrawal: Withdrawal errors: [UserError!]! }
  type MarkWithdrawalPaidPayload { success: Boolean! withdrawal: Withdrawal errors: [UserError!]! }

  extend type Query {
    myWithdrawals: [Withdrawal!]! @auth(requires: ["investor"])
    withdrawals(status: WithdrawalStatus): [Withdrawal!]! @auth(requires: ["withdrawals:view"])
  }

  extend type Mutation {
    requestWithdrawal(input: RequestWithdrawalInput!): RequestWithdrawalPayload! @auth(requires: ["investor"])
    approveWithdrawal(withdrawalId: ID!): ApproveWithdrawalPayload! @auth(requires: ["withdrawals:approve"])
    rejectWithdrawal(withdrawalId: ID!, reason: String!): RejectWithdrawalPayload! @auth(requires: ["withdrawals:approve"])
    markWithdrawalPaid(withdrawalId: ID!, providerReference: String): MarkWithdrawalPaidPayload! @auth(requires: ["withdrawals:approve"])
  }
`;
