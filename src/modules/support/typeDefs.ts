export const supportTypeDefs = /* GraphQL */ `
  enum TicketStatus { OPEN IN_PROGRESS RESOLVED CLOSED }

  type TicketMessage {
    id: ID!
    authorType: String!
    authorId: ID!
    body: String!
    attachmentUrls: [String!]!
    createdAt: DateTime!
  }

  type SupportTicket {
    id: ID!
    subject: String!
    status: TicketStatus!
    createdAt: DateTime!
    closedAt: DateTime
    user: User!
    assignedTo: AdminAccount
    messages: [TicketMessage!]!
  }

  type SupportTicketPayload { success: Boolean! ticket: SupportTicket errors: [UserError!]! }

  extend type Query {
    supportTickets(status: TicketStatus): [SupportTicket!]! @auth(requires: ["support:view"])
    supportTicket(id: ID!): SupportTicket @auth(requires: ["support:view"])
  }

  extend type Mutation {
    assignSupportTicket(ticketId: ID!, adminId: ID): SupportTicketPayload! @auth(requires: ["support:manage"])
    replySupportTicket(ticketId: ID!, body: String!): SupportTicketPayload! @auth(requires: ["support:manage"])
    closeSupportTicket(ticketId: ID!): SupportTicketPayload! @auth(requires: ["support:manage"])
  }
`;
