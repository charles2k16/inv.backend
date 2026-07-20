import * as authService from './service.js';
import { AppError } from '../../errors/AppError.js';
import { prisma } from '../../lib/prisma.js';
import type { GraphQLContext } from '../../graphql/context.js';

export const authResolvers = {
  Query: {
    me: (_: unknown, __: unknown, ctx: GraphQLContext) => {
      if (!ctx.user) throw new AppError('UNAUTHENTICATED', 'Not authenticated.');
      return prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    },
  },
  Mutation: {
    register: (_: unknown, { input }: any) =>
      authService.register({ ...input, dateOfBirth: new Date(input.dateOfBirth) }),
    login: (_: unknown, { input }: any) => authService.login(input.mobileNumber, input.password, input.deviceLabel),
    adminLogin: (_: unknown, { input }: any) => authService.adminLogin(input.email, input.password),
    requestOtp: (_: unknown, { mobileNumber, purpose }: any) => authService.requestOtp(mobileNumber, purpose),
    verifyOtp: (_: unknown, { mobileNumber, code, purpose }: any) => authService.verifyOtp(mobileNumber, code, purpose),
    forgotPassword: (_: unknown, { mobileNumber }: any) => authService.requestOtp(mobileNumber, 'PASSWORD_RESET'),
    resetPassword: (_: unknown, { input }: any) =>
      authService.resetPassword(input.mobileNumber, input.otpCode, input.newPassword),
    refreshAccessToken: (_: unknown, { refreshToken }: any) => authService.refreshAccessToken(refreshToken),
    updateProfile: (_: unknown, { input }: any, ctx: GraphQLContext) => {
      if (!ctx.user) throw new AppError('UNAUTHENTICATED', 'Not authenticated.');
      return authService.updateProfile(ctx.user.id, input);
    },
    logout: (_: unknown, { sessionId }: any, ctx: GraphQLContext) => {
      if (!ctx.user) throw new AppError('UNAUTHENTICATED', 'Not authenticated.');
      const targetSessionId = sessionId ?? ctx.user.sessionId;
      if (!targetSessionId) throw new AppError('VALIDATION_ERROR', 'No session to log out of.');
      return authService.logout(targetSessionId);
    },
  },
};
