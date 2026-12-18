/**
 * Status-aware guest-invite validation. `platformFetch` folds every failure to
 * null, which makes a flaky connection look identical to a closed interview —
 * this probe keeps the two apart: only an HTTP 4xx from the server (it 404s
 * ended/disabled links) counts as "closed"; anything else is "unreachable" and
 * safe to retry.
 */
import { apiServerHttpBase } from '@/lib/network/apiServer';
import type { PublicInterviewSession } from '@/platform/api/interviewApi';

export type PublicSessionProbe =
  | { kind: 'ok'; session: PublicInterviewSession }
  | { kind: 'closed' }
  | { kind: 'unreachable' };

/** Backoff between automatic attempts (initial try + one per delay). */
const GUEST_GATE_RETRY_DELAYS_MS: readonly number[] = [800, 2400];

const PROBE_TIMEOUT_MS = 8000;

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  /** Backoff schedule; defaults to {@link GUEST_GATE_RETRY_DELAYS_MS}. */
  delays?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

async function probeOnce(
  token: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<PublicSessionProbe> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(
      `${apiServerHttpBase()}/api/interviews/token/${encodeURIComponent(token)}`,
      { signal: ctrl.signal },
    );
    // Only definitive "gone" statuses mean closed. The API answers 404 for an
    // ended, disabled or unknown link and never 403, so a 403 here comes from
    // the edge (WAF, proxy, rate limiter) and must stay retryable — treating it
    // as closed told candidates with a perfectly valid invite it had expired.
    if (res.status === 404 || res.status === 410) return { kind: 'closed' };
    if (res.status >= 400 && res.status < 500) return { kind: 'unreachable' };
    if (!res.ok) return { kind: 'unreachable' };
    const session = (await res.json().catch(() => null)) as PublicInterviewSession | null;
    if (!session) return { kind: 'unreachable' };
    // The server already 404s non-active sessions; treat a stale body the same.
    if (session.status !== 'active') return { kind: 'closed' };
    return { kind: 'ok', session };
  } catch {
    return { kind: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Validate a guest token with bounded retry + backoff on transient failures. */
export async function probePublicInterviewSession(
  token: string,
  opts: ProbeOptions = {},
): Promise<PublicSessionProbe> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const delays = opts.delays ?? GUEST_GATE_RETRY_DELAYS_MS;
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? PROBE_TIMEOUT_MS;

  let probe = await probeOnce(token, fetchImpl, timeoutMs);
  for (const delay of delays) {
    if (probe.kind !== 'unreachable') return probe;
    await sleep(delay);
    probe = await probeOnce(token, fetchImpl, timeoutMs);
  }
  return probe;
}
