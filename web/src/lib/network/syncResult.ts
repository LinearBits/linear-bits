export interface SyncResult {
  ok: boolean;
  retryable: boolean;
  status: number;
  code: string;
  /** Optional server-acknowledged payload (e.g. merged cards after PUT). */
  value?: unknown;
}

export const SYNC_OK: SyncResult = {
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
};

export function syncFailure(status: number, error = ''): SyncResult {
  const normalizedStatus = Number.isFinite(status) ? Math.max(0, Math.round(status)) : 0;
  const normalizedError = error.toLowerCase();
  const retryable =
    normalizedStatus === 0 ||
    normalizedStatus === 408 ||
    normalizedStatus === 425 ||
    normalizedStatus === 429 ||
    normalizedStatus >= 500;

  let code = `http_${normalizedStatus}`;
  if (normalizedStatus === 0) {
    code = normalizedError.includes('timeout') ? 'timeout' : 'network_error';
  } else if (normalizedStatus === 400) {
    code = 'bad_request';
  } else if (normalizedStatus === 401) {
    code = 'unauthorized';
  } else if (normalizedStatus === 403) {
    code = 'forbidden';
  } else if (normalizedStatus === 404) {
    code = 'not_found';
  } else if (normalizedStatus === 408) {
    code = 'timeout';
  } else if (normalizedStatus === 409) {
    // The guest import is spent for good: the account already imported once,
    // or its 14-day window closed.
    code =
      normalizedError === 'guest import already used'
        ? 'guest_import_used'
        : normalizedError === 'guest import window closed'
          ? 'guest_import_closed'
          : 'conflict';
  } else if (normalizedStatus === 425) {
    code = 'too_early';
  } else if (normalizedStatus === 429) {
    code = 'rate_limited';
  } else if (normalizedStatus >= 500) {
    code = 'server_error';
  }

  return { ok: false, retryable, status: normalizedStatus, code };
}
