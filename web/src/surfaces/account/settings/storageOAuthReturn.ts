import { isStorageProviderId, type StorageProviderId } from '@/platform/api/profileIntegrationsApi';

/**
 * The query the API's storage OAuth callback lands on:
 * `/profile?storageProvider=<id>&storageStatus=<status>#integrations`.
 */
export interface StorageOAuthReturn {
  provider: StorageProviderId | null;
  status: string;
}

export const STORAGE_OAUTH_RETURN_KEYS = ['storageProvider', 'storageStatus'] as const;

export function readStorageOAuthReturn(search: string): StorageOAuthReturn | null {
  const params = new URLSearchParams(search);
  const status = params.get('storageStatus')?.trim();
  if (!status) return null;
  const provider = params.get('storageProvider');
  return { provider: isStorageProviderId(provider) ? provider : null, status };
}

const FAILURE_COPY: Record<string, string> = {
  denied: 'You cancelled the authorization, so nothing was connected.',
  insufficient_scope:
    'The provider granted less access than exports need. Connect again and allow file access.',
  unavailable: 'This storage provider is not set up on the server yet.',
  invalid_state: 'The authorization link expired. Start the connection again.',
  invalid_session: 'You were signed out during authorization. Sign in and connect again.',
};

/** Copy for the result, written for the person who just came back from the provider. */
export function storageOAuthReturnMessage(
  result: StorageOAuthReturn,
  providerLabel: string,
): { tone: 'good' | 'bad'; text: string } {
  if (result.status === 'connected') {
    return { tone: 'good', text: `${providerLabel} is connected and verified.` };
  }
  return {
    tone: 'bad',
    // Own keys only: the status comes from the URL, and `?storageStatus=__proto__`
    // handed the notice `Object.prototype` as its text, which React cannot render.
    text: Object.hasOwn(FAILURE_COPY, result.status)
      ? FAILURE_COPY[result.status]!
      : `${providerLabel} could not be connected. Try again in a moment.`,
  };
}
