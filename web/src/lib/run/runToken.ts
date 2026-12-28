import { apiUrl, readJson, requestSignal } from '@linearbits/shared/api';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import type { RunQuotaInfo } from './runnerTypes';

/** Short-lived authorization for one free sandbox execution or debug trace. */

export type RunTokenAction = 'run' | 'debug';

/** A 402 is not always an empty month. A leftover that cannot cover the price says so. */
export function insufficientTokenMessage(balance?: number, cost?: number): string {
  if (typeof balance === 'number' && balance > 0 && (typeof cost !== 'number' || cost > balance)) {
    const left = `${balance} ${balance === 1 ? 'token' : 'tokens'}`;
    return `${left} left cannot cover it.`;
  }
  return 'You are out of tokens for this month.';
}

interface RunTokenGrant {
  ok: true;
  token: string;
  /** Epoch ms the proxy stops accepting this token. */
  expiresAt: number;
  cost: number;
  /** Tokens left after the debit; -1 for unlimited plans. */
  balance: number;
  unlimited: boolean;
  /** True when this attempt's nonce had already been paid for (a retry). */
  replayed: boolean;
  /** Today's allowance after this run, for a Free member on the daily meter. */
  quota?: RunQuotaInfo;
}

interface RunTokenDenial {
  ok: false;
  /**
   * `insufficient` — the wallet is empty; the caller shows the upgrade path.
   * `signin`       — anonymous viewer; the caller shows the sign-in path.
   * `pro`          — signed in without a paid plan; running code is a Pro
   *                  service, so the caller shows the upgrade path.
   * `quota`        — signed in, and today's free sandbox runs are used; the
   *                  caller shows the upgrade path with the refill time.
   * `unmetered`    — no meter is in force here (local dev, or an operator
   *                  deactivated the price row). RUN ANYWAY.
   * `unavailable`  — the API could not answer. The proxy will refuse the run,
   *                  so the caller reports a runner outage, not a paywall.
   * `ceiling`      — today's run ceiling is reached (the account's own, or the
   *                  whole sandbox's). Not a paywall: upgrading changes nothing
   *                  until UTC midnight, so the caller shows the reset time.
   * `account_changed` — the cookie belongs to a different profile than the Run click.
   */
  reason:
    | 'insufficient'
    | 'signin'
    | 'pro'
    | 'quota'
    | 'unmetered'
    | 'unavailable'
    | 'ceiling'
    | 'account_changed';
  message: string;
  quota?: RunQuotaInfo;
  /** With `pro`: the entitlement the server named (`premium_content` = this problem is Pro). */
  feature?: string;
  /** With `pro` or `quota`: the shared usage-limit body when an allowance is spent. */
  usageLimit?: { key: string; limit: number; period: string; resetsAt?: string };
  cost?: number;
  balance?: number;
  allowance?: number;
  /** ISO timestamp the next month's tokens land. */
  periodEnd?: string;
  minPlan?: string;
  /** `user` or `global` on a `ceiling` denial. */
  scope?: string;
  /** ISO timestamp the ceiling resets (UTC midnight). */
  resetsAt?: string;
}

export type RunTokenOutcome = RunTokenGrant | RunTokenDenial;

interface RunTokenResponse {
  token?: string;
  expires_at?: string;
  cost?: number;
  balance?: number;
  unlimited?: boolean;
  replayed?: boolean;
  reason?: string;
  error?: string;
  allowance?: number;
  period_end?: string;
  min_plan?: string;
  limit?: number;
  remaining?: number;
  resets_at?: string;
  scope?: string;
  period?: string;
  feature?: string;
  key?: string;
  quota?: { limit?: number; remaining?: number; resets_at?: string; period?: string };
}

function quotaInfo(
  body: { limit?: number; remaining?: number; resets_at?: string; period?: string } | undefined,
): RunQuotaInfo | undefined {
  if (!body || typeof body.limit !== 'number' || typeof body.remaining !== 'number')
    return undefined;
  return {
    limit: body.limit,
    remaining: body.remaining,
    resetsAt: body.resets_at ?? '',
    ...(body.period ? { period: body.period } : {}),
  };
}

/**
 * A 16-byte lowercase-hex id, in the shape the server validates.
 *
 * It is the charge key and the token nonce at once, so one of these buys
 * exactly one execution. Cryptographic randomness matters: a predictable id
 * would let one tab spend another's paid run.
 */
export function newRunNonce(): string {
  const bytes = new Uint8Array(16);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    // Non-browser contexts (plain-node tests). Never reached where a real
    // wallet is at stake, and still 128 bits of collision space.
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function denial(reason: RunTokenDenial['reason'], message: string): RunTokenDenial {
  return { ok: false, reason, message };
}

/**
 * Charge the wallet for one execution and return a single-use token.
 *
 * `nonce` is BOTH the charge key and the token's nonce, and that is what makes
 * the meter airtight: the server debits once per nonce and the proxy spends a
 * nonce once, so a replayed request can only ever produce a token that has
 * already been used. Pass the SAME nonce to retry an execution that never
 * reached the sandbox — that retry is free — and a fresh one for a new run.
 *
 * The request is bounded: the caller's `signal` (a run's own deadline, a Stop
 * click) is combined with the platform's request cap, so an API that accepts
 * the connection and never answers ends as `unavailable` instead of holding the
 * Run button down. A mint that lands after that is not lost — the retry presents
 * the same nonce and the server replays the debit rather than taking another.
 * A signed-in caller supplies the profile at the click so a changed cookie
 * cannot spend another account's quota or mint its runner token.
 */
export async function acquireRunToken(
  action: RunTokenAction,
  nonce: string,
  signal?: AbortSignal,
  problemId?: string,
  expectedProfileId?: string,
): Promise<RunTokenOutcome> {
  let response: Response;
  try {
    response = await fetch(apiUrl('/api/learning/run-token'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        nonce,
        ...(problemId ? { problem_id: problemId } : {}),
        ...(expectedProfileId ? { expected_profile_id: expectedProfileId } : {}),
      }),
      signal: requestSignal(signal),
    });
  } catch {
    return denial('unavailable', 'Could not reach the run service. Check your connection.');
  }

  // 404 means this API predates metered runs. Treat it as "no meter here"
  // rather than a paywall: during a rolling deploy the old API is still serving
  // some requests, and a learner mid-session must not be told they are out of
  // tokens by a server that has never heard of them.
  if (response.status === 404) {
    return denial('unmetered', 'Runs are not metered on this deployment.');
  }
  if (response.status === 401) {
    publishSessionUnauthorized('/api/learning/run-token');
    return denial('signin', 'Sign in and upgrade to Pro to run code.');
  }
  if (response.status === 412) {
    return denial('account_changed', 'Account changed while starting the run. Try again.');
  }

  const body = (await readJson<RunTokenResponse>(response)) ?? {};

  if (response.status === 402 && body.reason === 'run_quota_exhausted') {
    const quota = quotaInfo(body);
    return {
      ok: false,
      reason: 'quota',
      message: `You have used ${periodPossessive(body.period)} free sandbox runs.`,
      ...(quota ? { quota } : {}),
      ...(body.min_plan ? { minPlan: body.min_plan } : {}),
    };
  }
  if (response.status === 429 && body.reason === 'run_ceiling') {
    return {
      ok: false,
      reason: 'ceiling',
      message: ceilingMessage(body.scope, body.resets_at),
      ...(body.scope ? { scope: body.scope } : {}),
      ...(body.resets_at ? { resetsAt: body.resets_at } : {}),
    };
  }
  if (response.status === 402 && body.reason === 'usage_limit_reached') {
    // The shared usage-limit body (migration 299): a period's allowance is
    // spent. Sandbox runs ride the 'quota' path, which repaints the Run button
    // from the server's count and names the refill; a spent debug taster rides
    // 'pro' with the allowance attached, so a Pro cap reads as a limit notice
    // rather than an upgrade pitch.
    const usageLimit = {
      key: typeof body.key === 'string' ? body.key : '',
      limit: typeof body.limit === 'number' ? body.limit : 0,
      period: typeof body.period === 'string' ? body.period : 'day',
      ...(typeof body.resets_at === 'string' ? { resetsAt: body.resets_at } : {}),
    };
    if (action === 'run' || usageLimit.key === 'sandbox_runs') {
      const quota = quotaInfo(body);
      return {
        ok: false,
        reason: 'quota',
        message: `You have used ${periodPossessive(body.period)} sandbox runs.`,
        usageLimit,
        ...(quota ? { quota } : {}),
        ...(body.min_plan ? { minPlan: body.min_plan } : {}),
      };
    }
    const count = usageLimit.limit > 0 ? `${usageLimit.limit} ` : '';
    return {
      ok: false,
      reason: 'pro',
      message: `You have used ${periodPossessive(body.period)} ${count}debug traces.`,
      usageLimit,
      ...(body.min_plan ? { minPlan: body.min_plan } : {}),
    };
  }
  if (response.status === 402 && body.reason === 'pro_required') {
    const problemLocked = body.feature === 'premium_content';
    return {
      ok: false,
      reason: 'pro',
      message: problemLocked
        ? 'Running this problem is part of Pro.'
        : 'Running code is part of Pro.',
      ...(typeof body.feature === 'string' ? { feature: body.feature } : {}),
      ...(body.min_plan ? { minPlan: body.min_plan } : {}),
    };
  }
  if (response.status === 402) {
    return {
      ok: false,
      reason: 'insufficient',
      message: insufficientTokenMessage(body.balance, body.cost),
      ...(typeof body.cost === 'number' ? { cost: body.cost } : {}),
      ...(typeof body.balance === 'number' ? { balance: body.balance } : {}),
      ...(typeof body.allowance === 'number' ? { allowance: body.allowance } : {}),
      ...(body.period_end ? { periodEnd: body.period_end } : {}),
      ...(body.min_plan ? { minPlan: body.min_plan } : {}),
    };
  }
  if (!response.ok || !body.token) {
    if (response.status >= 500 && response.status !== 501) {
      return denial('unavailable', 'The run service is unavailable right now. Try again shortly.');
    }
    const problem = body as { detail?: unknown; error?: unknown; title?: unknown };
    const msg = [problem.detail, problem.error, problem.title].find(
      (v): v is string => typeof v === 'string' && v.trim() !== '',
    );
    return denial(
      'unavailable',
      msg?.trim() || 'The run service is unavailable right now. Try again shortly.',
    );
  }

  const expiresAt = Date.parse(body.expires_at ?? '');
  const quota = quotaInfo(body.quota);
  return {
    ok: true,
    token: body.token,
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 60_000,
    cost: typeof body.cost === 'number' ? body.cost : 0,
    balance: typeof body.balance === 'number' ? body.balance : 0,
    unlimited: body.unlimited === true,
    replayed: body.replayed === true,
    ...(quota ? { quota } : {}),
  };
}

/** "today's", "this week's", "this month's" — or "your" for a total allowance. */
export function periodPossessive(period: string | undefined): string {
  switch (period) {
    case 'week':
      return "this week's";
    case 'month':
      return "this month's";
    case 'never':
      return 'your';
    default:
      return "today's";
  }
}

/** Operator-side cost ceiling copy. The reset is UTC midnight, said in local time. */
function ceilingMessage(scope: string | undefined, resetsAt: string | undefined): string {
  const at = Date.parse(resetsAt ?? '');
  const when = Number.isFinite(at)
    ? ` It resets at ${new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`
    : ' It resets at midnight UTC.';
  return scope === 'global'
    ? `The sandbox has reached its daily run limit.${when}`
    : `This account has reached today's run limit.${when}`;
}
