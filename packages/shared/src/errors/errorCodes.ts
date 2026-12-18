export type ErrorCodeService = 'auth' | 'billing' | 'learning' | 'jobs' | 'erp' | 'platform';

export interface ErrorCodeDefinition {
  readonly description: string;
  readonly resolution?: string;
}

export const HTTP_ERROR_CODES: Readonly<Record<number, ErrorCodeDefinition>> = {
  401: {
    description: 'Authentication is required or the session has expired.',
    resolution: 'Sign in again and retry the request.',
  },
  403: {
    description: 'The active account or role does not have permission for this action.',
    resolution: 'Check account entitlements or workspace role assignments.',
  },
  404: {
    description: 'The requested resource does not exist or is no longer accessible.',
  },
  409: {
    description: 'The request conflicts with the current server state.',
    resolution: 'Refresh the resource and retry.',
  },
  422: {
    description: 'The request payload could not be processed in the current state.',
  },
  429: {
    description: 'Rate limit reached.',
    resolution: 'Wait for the Retry-After window before trying again.',
  },
  500: {
    description: 'An unexpected server error occurred.',
  },
  503: {
    description: 'The service is temporarily unavailable.',
  },
};

export const ERROR_CODES: Readonly<
  Record<ErrorCodeService, Readonly<Record<string, ErrorCodeDefinition>>>
> = {
  auth: {
    session_expired: {
      description: 'Your session expired.',
      resolution: 'Sign in again to continue.',
    },
    unverified_email: {
      description: 'This action requires a verified email address.',
    },
  },
  billing: {
    usage_limit_reached: {
      description: 'Your plan usage allowance has been reached for this period.',
      resolution: 'Upgrade your plan or wait for the allowance to reset.',
    },
  },
  learning: {
    'content-version-stale': {
      description: 'This problem or lesson was updated since it was loaded.',
      resolution: 'Reload the page to work against the latest version.',
    },
  },
  jobs: {
    insufficient_credits: {
      description: 'Not enough credits remain for this AI Apply action.',
    },
  },
  erp: {
    tenant_scope_required: {
      description: 'A tenant and company scope header are required for this endpoint.',
    },
  },
  platform: {
    empty_response: {
      description: 'The server returned an empty response body where JSON was expected.',
    },
    malformed_response: {
      description: 'The server response did not match the expected contract.',
    },
    network_unreachable: {
      description: 'Could not reach the server.',
      resolution: 'Check your connection and try again.',
    },
  },
};
