import { ApiErrorShape } from './types';

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'MFA_REQUIRED'
  | 'IP_HOLD_ACTIVE'
  | 'IMMUTABLE_RECORD'
  | 'INVALID_TRANSITION'
  | 'PAYLOAD_TOO_LARGE'
  | 'INTERNAL_ERROR';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  MFA_REQUIRED: 403,
  IP_HOLD_ACTIVE: 409,
  IMMUTABLE_RECORD: 409,
  INVALID_TRANSITION: 409,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown;
  public readonly requestId: string;

  constructor(code: ErrorCode, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code] ?? 500;
    this.details = details;
    this.requestId = requestId ?? generateRequestId();
  }

  toApiShape(overrideRequestId?: string): ApiErrorShape {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      requestId: overrideRequestId ?? this.requestId,
    };
  }
}

export function toErrorResponse(err: unknown, overrideRequestId?: string): ApiErrorShape {
  if (err instanceof AppError) {
    return err.toApiShape(overrideRequestId);
  }
  return {
    code: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : 'Unexpected server error.',
    requestId: overrideRequestId ?? generateRequestId(),
  };
}

export function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `req_${globalThis.crypto.randomUUID().slice(0, 12)}`;
  }
  return `req_${Math.random().toString(36).slice(2, 14)}`;
}
