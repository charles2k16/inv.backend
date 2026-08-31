export const transparencyTypeDefs = /* GraphQL */ `
  type TransparencyPost {
    id: ID!
    title: String!
    body: String!
    postType: String!
    mediaUrls: [String!]!
    publishedAt: DateTime!
    category: InvestmentCategory
  }

  input CreateTransparencyPostInput {
    title: String!
    body: String!
    postType: String!
    categoryId: ID
    mediaUrls: [String!]
  }

  type TransparencyPostPayload { success: Boolean! post: TransparencyPost errors: [UserError!]! }
  type SimpleTransparencyPayload { success: Boolean! errors: [UserError!]! }

  extend type Query {
    transparencyPosts: [TransparencyPost!]! @auth(requires: ["transparency:publish"])
  }

  extend type Mutation {
    createTransparencyPost(input: CreateTransparencyPostInput!): TransparencyPostPayload! @auth(requires: ["transparency:publish"])
    deleteTransparencyPost(id: ID!): SimpleTransparencyPayload! @auth(requires: ["transparency:publish"])
  }
`;
