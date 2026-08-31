export const kycTypeDefs = /* GraphQL */ `
  type KycDocument {
    id: ID!
    documentType: String!
    documentUrl: String!
    status: KycStatus!
    rejectionReason: String
    createdAt: DateTime!
    reviewedAt: DateTime
    user: User!
  }

  type KycReviewPayload {
    success: Boolean!
    document: KycDocument
    errors: [UserError!]!
  }

  extend type Query {
    kycDocuments(status: KycStatus): [KycDocument!]! @auth(requires: ["kyc:review"])
  }

  extend type Mutation {
    approveKyc(documentId: ID!): KycReviewPayload! @auth(requires: ["kyc:review"])
    rejectKyc(documentId: ID!, reason: String!): KycReviewPayload! @auth(requires: ["kyc:review"])
  }
`;
