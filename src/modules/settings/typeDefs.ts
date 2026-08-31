export const settingsTypeDefs = /* GraphQL */ `
  type Setting {
    key: String!
    value: JSON!
    description: String
    updatedAt: DateTime!
  }

  type SettingPayload {
    success: Boolean!
    setting: Setting
    errors: [UserError!]!
  }

  extend type Query {
    settings: [Setting!]! @auth(requires: ["settings:view"])
  }

  extend type Mutation {
    updateSetting(key: String!, value: JSON!): SettingPayload! @auth(requires: ["settings:manage"])
  }
`;
