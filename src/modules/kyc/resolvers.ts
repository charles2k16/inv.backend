import * as kycService from './service.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const kycResolvers = {
  Query: {
    kycDocuments: (_: unknown, { status }: any) => kycService.listKycDocuments(status),
  },
  Mutation: {
    approveKyc: (_: unknown, { documentId }: any, ctx: GraphQLContext) =>
      kycService.approveKyc(ctx.admin!.id, documentId),
    rejectKyc: (_: unknown, { documentId, reason }: any, ctx: GraphQLContext) =>
      kycService.rejectKyc(ctx.admin!.id, documentId, reason),
  },
  KycDocument: {
    user: (parent: { user?: unknown; userId: string }, _: unknown, ctx: GraphQLContext) =>
      parent.user ?? ctx.loaders.userById.load(parent.userId),
  },
};
