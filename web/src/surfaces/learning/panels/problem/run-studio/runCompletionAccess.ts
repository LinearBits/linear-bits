import type { AuthApi } from '@/platform/session/authContext';

type RunAuthState = Pick<AuthApi, 'loading' | 'authUnavailable' | 'profile' | 'isAnonymous'>;

export type RunCompletionAccess = {
  mode: 'guest' | 'trusted' | 'unavailable';
  unavailableMessage: string;
};

export function resolveRunCompletionAccess(
  auth: RunAuthState | null,
  attestationEnabled: boolean,
  pairSupported: boolean,
  canSavePersonalization = true,
): RunCompletionAccess {
  if (auth === null) return { mode: 'guest', unavailableMessage: '' };
  // 'unavailable' records nothing: startTrustedVerification returns before
  // recordCompletion, so only a verified pass reaches My Learning. These
  // messages must say that, and why, rather than claim the solve was saved.
  if (auth.loading || auth.authUnavailable) {
    return {
      mode: 'unavailable',
      unavailableMessage:
        'Your account session could not be confirmed, so this pass could not be verified and was not added to My Learning.',
    };
  }
  if (!auth.profile || auth.isAnonymous) return { mode: 'guest', unavailableMessage: '' };
  if (!canSavePersonalization) return { mode: 'guest', unavailableMessage: '' };
  if (!attestationEnabled) {
    return {
      mode: 'unavailable',
      unavailableMessage:
        'Secure verification is not configured right now, so this pass was not added to My Learning.',
    };
  }
  if (!pairSupported) {
    return {
      mode: 'unavailable',
      unavailableMessage:
        'Secure verification is not available for this problem, version, and language yet, so this pass was not added to My Learning.',
    };
  }
  return { mode: 'trusted', unavailableMessage: '' };
}
