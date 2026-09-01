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
    loginWithPin: (_: unknown, { input }: any) =>
      authService.loginWithPin(input.mobileNumber, input.pin, input.deviceLabel),
    setPin: (_: unknown, { input }: any, ctx: GraphQLContext) => {
      if (!ctx.user) throw new AppError('UNAUTHENTICATED', 'Not authenticated.');
      return authService.setPin(ctx.user.id, input.pin, input.confirmPin);
    },
    resetPinWithPassword: (_: unknown, { input }: any) =>
      authService.resetPinWithPassword(input.mobileNumber, input.password, input.pin, input.confirmPin),
    adminLogin: (_: unknown, { input }: any) => authService.adminLogin(input.email, input.password),
    requestOtp: (_: unknown, { mobileNumber, purpose }: any) => authService.requestOtp(mobileNumber, purpose),
    verifyOtp: (_: unknown, { mobileNumber, code, purpose }: any) => authService.verifyOtp(mobileNumber, code, purpose),
    forgotPassword: (_: unknown, { mobileNumber }: any) => authService.requestOtp(mobileNumber, 'PASSWORD_RESET'),
    resetPassword: (_: unknown, { input }: any) =>
      authService.resetPassword(input.mobileNumber, input.otpCode, input.newPassword),
    refreshAccessToken: (_: unknown, { refreshToken }: any) => authService.refreshAccessToken(refreshToken),
    refreshAdminAccessToken: (_: unknown, { refreshToken }: any) => authService.refreshAdminAccessToken(refreshToken),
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
  User: {
    hasPin: (user: { pinHash?: string | null; hasPin?: boolean }) =>
      typeof user.hasPin === 'boolean' ? user.hasPin : Boolean(user.pinHash),
  },
  // Prisma returns AdminRole / RolePermission join rows; GraphQL expects the
  // nested Role / Permission objects. Unwrap here so every AdminAccount /
  // Role payload (login, me, lists) stays shape-correct without mapping in
  // each service method.
  AdminAccount: {
    roles: (admin: { roles?: Array<{ role?: unknown } | Record<string, unknown>> }) => {
      const rows = admin.roles ?? [];
      return rows.map((row) => ('role' in row && row.role ? row.role : row));
    },
    permissions: (admin: any) => {
      if (Array.isArray(admin.permissions) && typeof admin.permissions[0] === 'string') {
        return admin.permissions;
      }
      const roles = admin.roles ?? [];
      return Array.from(
        new Set(
          roles.flatMap((ar: any) => {
            const role = ar.role ?? ar;
            const perms = role.permissions ?? [];
            return perms.map((rp: any) => (rp.permission ? rp.permission.code : rp.code)).filter(Boolean);
          }),
        ),
      );
    },
  },
  Role: {
    permissions: (role: { permissions?: Array<{ permission?: unknown } | Record<string, unknown>> }) => {
      const rows = role.permissions ?? [];
      return rows.map((row) => ('permission' in row && row.permission ? row.permission : row));
    },
  },
};
