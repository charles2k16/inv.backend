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
  ]);

  const resolvers = mergeResolvers([
    scalarResolvers,
    authResolvers,
    investmentsResolvers,
    depositsResolvers,
    withdrawalsResolvers,
    walletsResolvers,
    referralsResolvers,
  ]);

  const schema = makeExecutableSchema({ typeDefs, resolvers });
  return applyAuthDirective(schema);
}
