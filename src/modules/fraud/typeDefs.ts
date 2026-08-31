export const fraudTypeDefs = /* GraphQL */ `
  enum FraudFlagStatus { OPEN REVIEWING DISMISSED CONFIRMED }

  type FraudFlag {
    id: ID!
    type: String!
    details: JSON!
    status: FraudFlagStatus!
    createdAt: DateTime!
    resolvedAt: DateTime
    user: User!
  }

  type FraudFlagPayload { success: Boolean! flag: FraudFlag errors: [UserError!]! }

  extend type Query {
    fraudFlags(status: FraudFlagStatus): [FraudFlag!]! @auth(requires: ["fraud:view"])
  }

  extend type Mutation {
    reviewFraudFlag(flagId: ID!, status: FraudFlagStatus!): FraudFlagPayload! @auth(requires: ["fraud:review"])
  }
`;
