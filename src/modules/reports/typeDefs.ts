export const reportsTypeDefs = /* GraphQL */ `
  enum ReportFormat { CSV XLSX PDF }

  type Report {
    id: ID!
    type: String!
    format: ReportFormat!
    periodStart: DateTime!
    periodEnd: DateTime!
    fileUrl: String!
    createdAt: DateTime!
  }

  input GenerateReportInput {
    type: String!
    format: ReportFormat!
    periodStart: DateTime!
    periodEnd: DateTime!
  }

  type ReportPayload { success: Boolean! report: Report errors: [UserError!]! }

  extend type Query {
    reports: [Report!]! @auth(requires: ["reports:view"])
  }

  extend type Mutation {
    generateReport(input: GenerateReportInput!): ReportPayload! @auth(requires: ["reports:generate"])
  }
`;
