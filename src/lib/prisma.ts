import { PrismaClient } from '@prisma/client';

// Single shared instance — Prisma manages its own connection pool internally;
// creating a new PrismaClient per request would exhaust Postgres connections
// under load (see Phase 2 §5 on PgBouncer sizing).
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
