import * as settingsService from './service.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const settingsResolvers = {
  Query: {
    settings: () => settingsService.listSettings(),
  },
  Mutation: {
    updateSetting: (_: unknown, { key, value }: any, ctx: GraphQLContext) =>
      settingsService.updateSetting(ctx.admin!.id, key, value),
  },
};
