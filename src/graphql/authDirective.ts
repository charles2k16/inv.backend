import { mapSchema, getDirective, MapperKind } from '@graphql-tools/utils';
import { defaultFieldResolver, GraphQLSchema } from 'graphql';
import { AppError } from '../errors/AppError.js';
import type { GraphQLContext } from './context.js';

// Implements the @auth(requires: [String!]) directive designed in Phase 4 §2.1.
// Wraps every annotated field resolver once, at schema-build time, rather
// than requiring each resolver to remember to check authorization itself.
export function applyAuthDirective(schema: GraphQLSchema): GraphQLSchema {
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (fieldConfig) => {
      const authDirective = getDirective(schema, fieldConfig, 'auth')?.[0] as { requires?: string[] } | undefined;
      if (!authDirective) return fieldConfig;

      const requires = authDirective.requires ?? [];
      const { resolve = defaultFieldResolver } = fieldConfig;

      fieldConfig.resolve = (source, args, context: GraphQLContext, info) => {
        assertAuthorized(context, requires);
        return resolve(source, args, context, info);
      };
      return fieldConfig;
    },
  });
}

function assertAuthorized(context: GraphQLContext, requires: string[]) {
  if (requires.includes('public')) return;

  if (requires.length === 0) {
    if (!context.user && !context.admin) throw new AppError('UNAUTHENTICATED', 'Authentication required.');
    return;
  }

  if (requires.includes('investor')) {
    if (!context.user) throw new AppError('UNAUTHENTICATED', 'Investor authentication required.');
    return;
  }

  if (requires.includes('admin')) {
    if (!context.admin) throw new AppError('UNAUTHENTICATED', 'Admin authentication required.');
    return;
  }

  // Remaining case: one or more specific permission codes (OR semantics).
  if (!context.admin) throw new AppError('UNAUTHENTICATED', 'Admin authentication required.');
  const hasPermission = requires.some((code) => context.admin!.permissions.includes(code));
  if (!hasPermission) throw new AppError('FORBIDDEN', `Requires one of: ${requires.join(', ')}`);
}
