export const authTypeDefs = /* GraphQL */ `
  enum UserStatus { ACTIVE SUSPENDED DEACTIVATED BANNED }
  enum KycStatus { NOT_SUBMITTED PENDING APPROVED REJECTED }
  enum OtpPurpose { MOBILE_VERIFICATION PASSWORD_RESET WITHDRAWAL_CONFIRMATION }
  enum AdminStatus { ACTIVE SUSPENDED }

  type UserError { field: String message: String! code: String! }

  type User {
    id: ID!
    firstName: String!
    lastName: String!
    mobileNumber: String!
    dateOfBirth: DateTime!
    status: UserStatus!
    kycStatus: KycStatus!
    referralCode: String!
    hasPin: Boolean!
    mobileVerifiedAt: DateTime
    lastLoginAt: DateTime
    createdAt: DateTime!
  }

  type Permission { id: ID! code: String! description: String }
  type Role { id: ID! name: String! permissions: [Permission!]! }
  type AdminAccount {
    id: ID!
    firstName: String!
    lastName: String!
    email: String!
    status: AdminStatus!
    roles: [Role!]!
    permissions: [String!]!
    lastLoginAt: DateTime
    createdAt: DateTime!
  }

  input RegisterInput {
    firstName: String!
    lastName: String!
    mobileNumber: String!
    dateOfBirth: DateTime!
    password: String!
    referralCode: String
  }
  type RegisterPayload { success: Boolean! user: User errors: [UserError!]! }

  input LoginInput { mobileNumber: String! password: String! deviceLabel: String }
  input LoginWithPinInput { mobileNumber: String! pin: String! deviceLabel: String }
  type LoginPayload { success: Boolean! accessToken: String refreshToken: String user: User errors: [UserError!]! }

  input SetPinInput { pin: String! confirmPin: String! }
  type SetPinPayload { success: Boolean! user: User errors: [UserError!]! }

  input ResetPinWithPasswordInput {
    mobileNumber: String!
    password: String!
    pin: String!
    confirmPin: String!
  }

  input AdminLoginInput { email: String! password: String! }
  type AdminLoginPayload { success: Boolean! accessToken: String refreshToken: String admin: AdminAccount errors: [UserError!]! }

  type RequestOtpPayload { success: Boolean! expiresInSeconds: Int errors: [UserError!]! }
  type VerifyOtpPayload { success: Boolean! errors: [UserError!]! }
  type ResetPasswordPayload { success: Boolean! errors: [UserError!]! }
  type RefreshTokenPayload { success: Boolean! accessToken: String refreshToken: String errors: [UserError!]! }
  type SimplePayload { success: Boolean! errors: [UserError!]! }

  input UpdateProfileInput { firstName: String, lastName: String }
  type UpdateProfilePayload { success: Boolean! user: User errors: [UserError!]! }

  input ResetPasswordInput { mobileNumber: String! otpCode: String! newPassword: String! }

  extend type Query {
    me: User! @auth(requires: ["investor"])
  }

  extend type Mutation {
    register(input: RegisterInput!): RegisterPayload! @auth(requires: ["public"])
    login(input: LoginInput!): LoginPayload! @auth(requires: ["public"])
    loginWithPin(input: LoginWithPinInput!): LoginPayload! @auth(requires: ["public"])
    setPin(input: SetPinInput!): SetPinPayload! @auth(requires: ["investor"])
    resetPinWithPassword(input: ResetPinWithPasswordInput!): SetPinPayload! @auth(requires: ["public"])
    adminLogin(input: AdminLoginInput!): AdminLoginPayload! @auth(requires: ["public"])
    requestOtp(mobileNumber: String!, purpose: OtpPurpose!): RequestOtpPayload! @auth(requires: ["public"])
    verifyOtp(mobileNumber: String!, code: String!, purpose: OtpPurpose!): VerifyOtpPayload! @auth(requires: ["public"])
    forgotPassword(mobileNumber: String!): RequestOtpPayload! @auth(requires: ["public"])
    resetPassword(input: ResetPasswordInput!): ResetPasswordPayload! @auth(requires: ["public"])
    refreshAccessToken(refreshToken: String!): RefreshTokenPayload! @auth(requires: ["public"])
    refreshAdminAccessToken(refreshToken: String!): RefreshTokenPayload! @auth(requires: ["public"])
    logout(sessionId: ID): SimplePayload! @auth(requires: ["investor"])
    updateProfile(input: UpdateProfileInput!): UpdateProfilePayload! @auth(requires: ["investor"])
  }
`;
