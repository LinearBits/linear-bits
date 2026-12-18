export type Fault = 'user' | 'platform' | 'third_party' | 'client';
export type ClassifiedBy = 'rule' | 'default';

export const DEFAULT_ERROR_MESSAGE =
  'API error happened while trying to communicate with the server.';

export interface LinearErrorInput {
  readonly message?: string;
  readonly code?: number;
  readonly errorCode?: string;
  readonly endpoint?: string;
  readonly method?: string;
  readonly requestId?: string;
  readonly retryAfterMs?: number;
  readonly details?: unknown;
  readonly cause?: unknown;
}

/**
 * Lightweight tagged error base class (plain TypeScript, no `effect` runtime).
 * Separates user-facing `message` from PII-redacted `sentryMessage`.
 */
export abstract class LinearError extends Error {
  abstract readonly _tag: string;
  abstract readonly fault: Fault;
  abstract readonly retryable: boolean;
  readonly classifiedBy: ClassifiedBy;
  readonly code?: number;
  readonly errorCode?: string;
  readonly endpoint?: string;
  readonly method?: string;
  readonly requestId?: string;
  readonly retryAfterMs?: number;
  readonly details?: unknown;
  readonly sentryMessage: string;

  constructor(
    input: LinearErrorInput,
    options: {
      classifiedBy: ClassifiedBy;
      sentryMessage?: string;
    },
  ) {
    super(
      input.message || DEFAULT_ERROR_MESSAGE,
      input.cause !== undefined ? { cause: input.cause } : undefined,
    );
    this.name = this.constructor.name;
    this.classifiedBy = options.classifiedBy;
    if (input.code !== undefined) this.code = input.code;
    if (input.errorCode !== undefined) this.errorCode = input.errorCode;
    if (input.endpoint !== undefined) this.endpoint = input.endpoint;
    if (input.method !== undefined) this.method = input.method;
    if (input.requestId !== undefined) this.requestId = input.requestId;
    if (input.retryAfterMs !== undefined) this.retryAfterMs = input.retryAfterMs;
    if (input.details !== undefined) this.details = input.details;
    this.sentryMessage =
      options.sentryMessage ?? buildRedactedSentryMessage(this.constructor.name, input);
  }
}

function buildRedactedSentryMessage(tag: string, input: LinearErrorInput): string {
  const parts = [tag];
  if (input.method && input.endpoint) parts.push(`${input.method} ${input.endpoint}`);
  if (input.code !== undefined) parts.push(`status=${input.code}`);
  if (input.errorCode) parts.push(`code=${input.errorCode}`);
  return parts.join(' ');
}

export class NetworkUnreachableError extends LinearError {
  readonly _tag = 'NetworkUnreachableError' as const;
  readonly fault: Fault = 'client';
  readonly retryable = true;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class RequestAbortedError extends LinearError {
  readonly _tag = 'RequestAbortedError' as const;
  readonly fault: Fault = 'client';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class UnauthorizedError extends LinearError {
  readonly _tag = 'UnauthorizedError' as const;
  readonly fault: Fault = 'user';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class ForbiddenError extends LinearError {
  readonly _tag = 'ForbiddenError' as const;
  readonly fault: Fault = 'user';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class NotFoundError extends LinearError {
  readonly _tag = 'NotFoundError' as const;
  readonly fault: Fault = 'user';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class RateLimitedError extends LinearError {
  readonly _tag = 'RateLimitedError' as const;
  readonly fault: Fault = 'user';
  readonly retryable = true;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class ValidationError extends LinearError {
  readonly _tag = 'ValidationError' as const;
  readonly fault: Fault = 'user';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class MalformedResponseError extends LinearError {
  readonly _tag = 'MalformedResponseError' as const;
  readonly fault: Fault = 'platform';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'rule' });
  }
}

export class PlatformError extends LinearError {
  readonly _tag = 'PlatformError' as const;
  readonly fault: Fault = 'platform';
  readonly retryable: boolean;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'default' });
    this.retryable = input.code === 502 || input.code === 503 || input.code === 504;
  }
}

export class UnclassifiedApiError extends LinearError {
  readonly _tag = 'UnclassifiedApiError' as const;
  readonly fault: Fault = 'platform';
  readonly retryable = false;
  constructor(input: LinearErrorInput = {}) {
    super(input, { classifiedBy: 'default' });
  }
}

export function isLinearError(value: unknown): value is LinearError {
  return value instanceof LinearError;
}
