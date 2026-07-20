export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

// Thrown for exceptional / non-business-rule failures (Phase 4 ADR-012).
// Business-rule outcomes (insufficient balance, amount below minimum, a
// deposit that's already been reviewed, etc.) are NEVER thrown — each
// service function returns them as { success:false, errors:[...] } so the
// resolver can shape a typed Payload the client branches on as normal data.
export class AppError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'AppError';
  }
}

export type UserError = { field?: string; message: string; code: string };
