export const catalogTypeDefs = /* GraphQL */ `
  type AgricultureSectorAdmin {
    id: ID!
    categoryId: ID!
    name: String!
    slug: String!
    description: String!
    expectedDurationDays: Int!
    images: [String!]!
    videos: [String!]!
    isActive: Boolean!
    updates: [AgricultureSectorUpdate!]!
  }

  type AgricultureSectorUpdate {
    id: ID!
    title: String!
    body: String!
    images: [String!]!
    publishedAt: DateTime!
  }

  input CreateAgricultureSectorInput {
    categoryId: ID!
    name: String!
    slug: String!
    description: String!
    expectedDurationDays: Int!
    images: [String!]
    videos: [String!]
  }

  input CreateSectorUpdateInput {
    sectorId: ID!
    title: String!
    body: String!
    images: [String!]
  }

  type SectorPayload { success: Boolean! sector: AgricultureSectorAdmin errors: [UserError!]! }
  type SectorUpdatePayload { success: Boolean! update: AgricultureSectorUpdate errors: [UserError!]! }
  type SimpleSectorPayload { success: Boolean! errors: [UserError!]! }

  extend type Query {
    agricultureSectorsAdmin: [AgricultureSectorAdmin!]! @auth(requires: ["plans:view"])
  }

  extend type Mutation {
    createAgricultureSector(input: CreateAgricultureSectorInput!): SectorPayload! @auth(requires: ["plans:edit"])
    setAgricultureSectorActive(id: ID!, isActive: Boolean!): SimpleSectorPayload! @auth(requires: ["plans:edit"])
    createAgricultureSectorUpdate(input: CreateSectorUpdateInput!): SectorUpdatePayload! @auth(requires: ["plans:edit"])
  }
`;
