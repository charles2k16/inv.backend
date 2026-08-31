import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import DataLoader from 'dataloader';
import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';

export type AuthenticatedUser = { id: string; sessionId?: string };
export type AuthenticatedAdmin = { id: string; permissions: string[] };

export type GraphQLContext = {
  user?: AuthenticatedUser;
  admin?: AuthenticatedAdmin;
  loaders: {
    userById: DataLoader<string, any>;
    investmentById: DataLoader<string, any>;
    investmentPlanById: DataLoader<string, any>;
    investmentCategoryById: DataLoader<string, any>;
  };
};

type AccessTokenPayload = {
  sub: string;
  aud: 'investor' | 'admin';
  sessionId?: string;
  permissions?: string[];
};

// Builds a fresh context (and fresh DataLoaders — see Phase 4 §6.1 on why
// these must never be shared across requests) for every incoming operation.
export async function createContext({ req }: { req: Request }): Promise<GraphQLContext> {
  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  let user: AuthenticatedUser | undefined;
  let admin: AuthenticatedAdmin | undefined;

  if (token) {
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      if (payload.aud === 'investor') user = { id: payload.sub, sessionId: payload.sessionId };
      if (payload.aud === 'admin') admin = { id: payload.sub, permissions: payload.permissions ?? [] };
    } catch {
      // Invalid/expired token -> treated as unauthenticated; the @auth
      // directive decides whether that's acceptable for the field requested.
    }
  }

  return {
    user,
    admin,
    loaders: {
      userById: new DataLoader(async (ids: readonly string[]) => {
        const rows = await prisma.user.findMany({ where: { id: { in: [...ids] } } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        return ids.map((id) => byId.get(id) ?? null);
      }),
      investmentById: new DataLoader(async (ids: readonly string[]) => {
        const rows = await prisma.investment.findMany({ where: { id: { in: [...ids] } } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        return ids.map((id) => byId.get(id) ?? null);
      }),
      investmentPlanById: new DataLoader(async (ids: readonly string[]) => {
        const rows = await prisma.investmentPlan.findMany({ where: { id: { in: [...ids] } } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        return ids.map((id) => byId.get(id) ?? null);
      }),
      investmentCategoryById: new DataLoader(async (ids: readonly string[]) => {
        const rows = await prisma.investmentCategory.findMany({ where: { id: { in: [...ids] } } });
        const byId = new Map(rows.map((r) => [r.id, r]));
        return ids.map((id) => byId.get(id) ?? null);
      }),
    },
  };
}
