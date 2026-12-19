export type ToastVariant = 'good' | 'bad' | 'info';

/**
 * Shared helper for `{ ok, data | error }` mutation results.
 * `status` is optional — content/jobs APIs omit it; platformAuthRequest includes it.
 */
export type MutationResult<T> =
  | { ok: true; data: T; status?: number }
  | { ok: false; error: string; status?: number };

export function mutationErrorMessage(
  res: { ok: false; error: string },
  fallback = 'Request failed',
): string {
  return res.error?.trim() || fallback;
}

type ToastFn = (message: string, variant?: ToastVariant) => void;

/**
 * Apply a mutation result: toast success/failure and optionally refresh.
 * Returns whether the mutation succeeded.
 */
export function applyMutationResult<T>(
  res: MutationResult<T>,
  toast: ToastFn,
  opts: { successMessage: string; onSuccess?: (data: T) => void },
): res is { ok: true; data: T; status?: number } {
  if (res.ok) {
    toast(opts.successMessage, 'good');
    opts.onSuccess?.(res.data);
    return true;
  }
  toast(mutationErrorMessage(res), 'bad');
  return false;
}
