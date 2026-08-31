export const rbacTypeDefs = /* GraphQL */ `
  type AdminAccountListItem {
    id: ID!
    firstName: String!
    lastName: String!
    email: String!
    status: AdminStatus!
    roles: [Role!]!
    lastLoginAt: DateTime
    createdAt: DateTime!
  }

  input InviteAdminInput {
    firstName: String!
    lastName: String!
    email: String!
    roleIds: [ID!]!
    temporaryPassword: String!
  }

  type InviteAdminPayload {
    success: Boolean!
    admin: AdminAccount
    errors: [UserError!]!
  }

  type AdminActionPayload { success: Boolean! errors: [UserError!]! }

  extend type Query {
    adminAccounts: [AdminAccountListItem!]! @auth(requires: ["admin_accounts:view"])
    roles: [Role!]! @auth(requires: ["admin_roles:view"])
  }

  extend type Mutation {
    inviteAdmin(input: InviteAdminInput!): InviteAdminPayload! @auth(requires: ["admin_accounts:manage"])
    suspendAdmin(adminId: ID!): AdminActionPayload! @auth(requires: ["admin_accounts:manage"])
    activateAdmin(adminId: ID!): AdminActionPayload! @auth(requires: ["admin_accounts:manage"])
    setAdminRoles(adminId: ID!, roleIds: [ID!]!): AdminActionPayload! @auth(requires: ["admin_roles:manage"])
  }
`;
