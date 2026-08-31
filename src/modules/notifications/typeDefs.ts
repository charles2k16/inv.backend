export const notificationsTypeDefs = /* GraphQL */ `
  enum NotificationCategory { SYSTEM INVESTMENT WALLET REFERRAL ANNOUNCEMENT FOREX_UPDATE CRYPTO_UPDATE FARM_UPDATE MAINTENANCE }

  type AdminNotification {
    id: ID!
    title: String!
    body: String!
    category: NotificationCategory!
    isBroadcast: Boolean!
    createdAt: DateTime!
    recipientCount: Int!
  }

  type BroadcastPayload { success: Boolean! notification: AdminNotification errors: [UserError!]! }

  extend type Query {
    adminNotifications: [AdminNotification!]! @auth(requires: ["notifications:broadcast"])
  }

  extend type Mutation {
    broadcastNotification(title: String!, body: String!, category: NotificationCategory!): BroadcastPayload! @auth(requires: ["notifications:broadcast"])
  }
`;
