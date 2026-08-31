import { makeExecutableSchema } from '@graphql-tools/schema';
import { mergeTypeDefs, mergeResolvers } from '@graphql-tools/merge';
import { applyAuthDirective } from './authDirective.js';
import { DateTimeScalar, DecimalScalar, JSONScalar } from './scalars.js';

import { authTypeDefs, authResolvers } from '../modules/auth/index.js';
import { investmentsTypeDefs, investmentsResolvers } from '../modules/investments/index.js';
import { depositsTypeDefs, depositsResolvers } from '../modules/deposits/index.js';
import { withdrawalsTypeDefs, withdrawalsResolvers } from '../modules/withdrawals/index.js';
import { walletsTypeDefs, walletsResolvers } from '../modules/wallets/index.js';
import { referralsTypeDefs, referralsResolvers } from '../modules/referrals/index.js';
import { adminTypeDefs, adminResolvers } from '../modules/admin/index.js';
import { usersTypeDefs, usersResolvers } from '../modules/users/index.js';
import { kycTypeDefs, kycResolvers } from '../modules/kyc/index.js';
import { settingsTypeDefs, settingsResolvers } from '../modules/settings/index.js';
import { supportTypeDefs, supportResolvers } from '../modules/support/index.js';
import { fraudTypeDefs, fraudResolvers } from '../modules/fraud/index.js';
import { notificationsTypeDefs, notificationsResolvers } from '../modules/notifications/index.js';
import { transparencyTypeDefs, transparencyResolvers } from '../modules/transparency/index.js';
import { reportsTypeDefs, reportsResolvers } from '../modules/reports/index.js';
import { rbacTypeDefs, rbacResolvers } from '../modules/rbac/index.js';
import { catalogTypeDefs, catalogResolvers } from '../modules/catalog/index.js';

// Bare `type Query` / `type Mutation` (no braces) is valid SDL — the
// GraphQL grammar's FieldsDefinition is optional on a type declaration.
// Each module below supplies `extend type Query { ... }` /
// `extend type Mutation { ... }`, and mergeTypeDefs combines them into one
// valid schema. This is what keeps the "modular" half of "modular
// monolith" (Phase 2 ADR-001) real in the GraphQL layer, not just in the
// service layer — see Phase 4 §6 for the full module-boundary rationale.
//
// NOTE: `Subscription` is intentionally omitted here. Phase 4 designs
// real-time notifications over GraphQL Subscriptions + Redis pub/sub
// (ADR-007), but no module in this code slice implements a subscription
// field yet, and a `Subscription` type with zero fields is invalid SDL.
// Add it back (plus the graphql-ws / ioredis pub-sub wiring in server.ts)
// when the notifications module is built out.
const rootTypeDefs = /* GraphQL */ `
  scalar DateTime
  scalar Decimal
  scalar JSON

  directive @auth(requires: [String!]) on FIELD_DEFINITION

  type Query
  type Mutation
`;

const scalarResolvers = {
  DateTime: DateTimeScalar,
  Decimal: DecimalScalar,
  JSON: JSONScalar,
};

export function buildSchema() {
  const typeDefs = mergeTypeDefs([
    rootTypeDefs,
    authTypeDefs,
    investmentsTypeDefs,
    depositsTypeDefs,
    withdrawalsTypeDefs,
    walletsTypeDefs,
    referralsTypeDefs,
    adminTypeDefs,
    usersTypeDefs,
    kycTypeDefs,
    settingsTypeDefs,
    supportTypeDefs,
    fraudTypeDefs,
    notificationsTypeDefs,
    transparencyTypeDefs,
    reportsTypeDefs,
    rbacTypeDefs,
    catalogTypeDefs,
  ]);

  const resolvers = mergeResolvers([
    scalarResolvers,
    authResolvers,
    investmentsResolvers,
    depositsResolvers,
    withdrawalsResolvers,
    walletsResolvers,
    referralsResolvers,
    adminResolvers,
    usersResolvers,
    kycResolvers,
    settingsResolvers,
    supportResolvers,
    fraudResolvers,
    notificationsResolvers,
    transparencyResolvers,
    reportsResolvers,
    rbacResolvers,
    catalogResolvers,
  ]);

  const schema = makeExecutableSchema({ typeDefs, resolvers });
  return applyAuthDirective(schema);
}
