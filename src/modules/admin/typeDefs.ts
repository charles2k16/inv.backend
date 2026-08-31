export const adminTypeDefs = /* GraphQL */ `
  type AdminDashboardStats {
    totalUsers: Int!
    activeUsers: Int!
    totalActiveInvestments: Int!
    totalInvestedAmount: Decimal!
    pendingDepositsCount: Int!
    pendingWithdrawalsCount: Int!
    pendingKycCount: Int!
  }

  type AuditLog {
    id: ID!
    action: String!
    entityType: String!
    entityId: String!
    beforeState: JSON
    afterState: JSON
    createdAt: DateTime!
    actor: AdminAccount!
  }

  input AuditLogFilter {
    action: String
    entityType: String
    actorId: ID
  }

  extend type Query {
    adminMe: AdminAccount! @auth(requires: ["admin"])
    adminDashboardStats: AdminDashboardStats! @auth(requires: ["admin"])
    auditLogs(filter: AuditLogFilter, first: Int, after: ID): [AuditLog!]! @auth(requires: ["audit:view"])
  }

  extend type Mutation {
    adminLogout(refreshToken: String): SimplePayload! @auth(requires: ["admin"])
  }
`;
