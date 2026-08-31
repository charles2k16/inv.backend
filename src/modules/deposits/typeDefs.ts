export const depositsTypeDefs = /* GraphQL */ `
  enum DepositStatus { PENDING APPROVED REJECTED }

  type Deposit {
    id: ID!
    amount: Decimal!
    providerCode: PaymentProviderCode!
    providerReference: String
    proofUrl: String
    status: DepositStatus!
    rejectionReason: String
    createdAt: DateTime!
    user: User!
    investment: Investment
  }

  type ApproveDepositPayload { success: Boolean! deposit: Deposit investment: Investment errors: [UserError!]! }
  type RejectDepositPayload { success: Boolean! deposit: Deposit errors: [UserError!]! }

  extend type Query {
    myDeposits: [Deposit!]! @auth(requires: ["investor"])
    deposits(status: DepositStatus): [Deposit!]! @auth(requires: ["deposits:view"])
  }

  extend type Mutation {
    approveDeposit(depositId: ID!): ApproveDepositPayload! @auth(requires: ["deposits:approve"])
    rejectDeposit(depositId: ID!, reason: String!): RejectDepositPayload! @auth(requires: ["deposits:approve"])
  }
`;
