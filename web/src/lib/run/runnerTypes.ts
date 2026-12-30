import { chordHint } from '@/lib/utils/keyboard';
import { LANGUAGE_ALIASES } from '@/lib/editor/languageAliases';
import {
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGE_LABELS,
} from '@/lib/programmingLanguage';

export type RunEngine = 'worker' | 'piston';

/** Per-stream capture budget; a runaway print loop otherwise grows until the tab dies. */
export const WORKER_OUTPUT_LIMIT = 200_000;

export interface RunRequest {
  code: string;
  lang?: string;
  stdin?: string;
  timeoutMs?: number;
  /** Cancel waiting for an in-flight run (latest run wins). */
  signal?: AbortSignal;
  /**
   * What this sandbox slot is bought for. Defaults to a plain run, so a call
   * site cannot forget to pay: every path through the sandbox is metered unless
   * it explicitly is not billable.
   */
  meterAction?: 'run' | 'debug';
  /**
   * The charge key AND token nonce for this execution. Pass the SAME value to
   * retry an execution that never reached the sandbox — the server debits once
   * per key, so that retry is free. Omit and a fresh one is minted, which is a
   * new execution and pays for itself.
   */
  meterAttempt?: string;
  /**
   * The problem this code belongs to, when the run happens on a problem page.
   * The API refuses a run on a Pro-library problem (migration 306) for a viewer
   * who may only read it, before any allowance is spent, so the server is the
   * lock the Run button previews. Scratch, lesson and board runs send none.
   */
  meterProblemId?: string;
  expectedProfileId?: string;
}

/** Why a run never reached the sandbox. Set on RunResult.denied. */
/** Today's sandbox-run allowance after a run, as the server reported it. */
export interface RunQuotaInfo {
  limit: number;
  remaining: number;
  /** ISO timestamp the allowance refills; empty for a "never" period. */
  resetsAt: string;
  /** day, week, month or never; absent means day. */
  period?: string;
}

export interface RunDenial {
  /**
   * `insufficient` — the monthly token wallet is empty (offer the upgrade).
   * `signin`       — anonymous viewer (offer sign-in).
   * `pro`          — signed in without a paid plan (offer Pro).
   * `quota`        — signed in, and today's free runs are used (offer Pro,
   *                  naming when the allowance refills).
   * `unavailable`  — the metering API could not answer (an outage, not a wall).
   * `account_changed` — the cookie account changed before the run was bought.
   */
  reason:
    'insufficient' | 'signin' | 'pro' | 'quota' | 'unavailable' | 'ceiling' | 'account_changed';
  message: string;
  /** With `quota`: the day's allowance and when it refills. */
  quota?: RunQuotaInfo;
  /**
   * With `pro`: the entitlement the server named. `premium_content` means the
   * PROBLEM is in the Pro library (migration 306), not that runs are paid.
   */
  feature?: string;
  /**
   * With `pro`: the shared usage-limit body (migration 299) when a period's
   * allowance — a Free taster or a Pro cap — is spent: what ran out, the limit,
   * and when it refills.
   */
  usageLimit?: { key: string; limit: number; period: string; resetsAt?: string };
  cost?: number;
  balance?: number;
  allowance?: number;
  /** ISO timestamp the next month's tokens land. */
  periodEnd?: string;
  minPlan?: string;
}

export interface RunResult {
  /** Program ran and exited 0. */
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeMs: number;
  engine: RunEngine;
  /** Sandbox termination signal (for example SIGKILL on a Piston deadline). */
  terminationSignal?: string;
  /** Infrastructure failure (network, unsupported language, timeout) — not a program error. */
  error?: string;
  /**
   * Set when the run never happened because the wallet or the session refused
   * it. Distinct from `error` on purpose: a denial is a product state the UI
   * answers with a dialog, not an outage it reports as broken.
   */
  denied?: RunDenial;
  /**
   * What this execution cost, when it was charged. Carried on the result so a
   * caller can repaint the balance with the SERVER's figure in the same frame,
   * rather than firing a refetch and showing a stale number until it lands.
   * Absent for an unmetered run and for one that was never bought.
   */
  charged?: { cost: number; balance: number; unlimited: boolean };
  /**
   * Today's allowance after this run, for a Free member on the daily meter.
   * Absent for unlimited plans and unmetered deployments.
   */
  quota?: RunQuotaInfo;
}

function runnerEnv(name: 'VITE_PISTON_URL' | 'VITE_PISTON_LANGUAGES'): unknown {
  // Prefer process.env when set so vi.stubEnv / runtime overrides win over
  // Vite-loaded import.meta.env values from .env* files.
  const processEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env;
  if (processEnv?.[name] !== undefined) return processEnv[name];
  // Literal accesses only — a computed `import.meta.env[name]` makes Vite
  // inline the entire build-machine env object into the shipped chunk.
  switch (name) {
    case 'VITE_PISTON_URL':
      return import.meta.env.VITE_PISTON_URL as unknown;
    case 'VITE_PISTON_LANGUAGES':
      return import.meta.env.VITE_PISTON_LANGUAGES as unknown;
  }
}

/** True when VITE_PISTON_URL points at a self-hosted Piston instance. */
export function pistonConfigured(): boolean {
  const url = runnerEnv('VITE_PISTON_URL');
  return typeof url === 'string' && url.trim() !== '';
}

/** Whether the configured runner advertises this compiled language. */
export function pistonLanguageConfigured(lang?: string): boolean {
  if (!pistonConfigured()) return false;
  const normalized = normalizeRunLang(lang);
  const configured = runnerEnv('VITE_PISTON_LANGUAGES');
  if (typeof configured !== 'string' || configured.trim() === '') return true;
  const languages = configured
    .split(',')
    .map((value) => normalizeRunLang(value))
    .filter(Boolean);
  return languages.includes(normalized);
}

/**
 * Canonical lowercase language id, resolving common aliases (py → python, ts → typescript…).
 *
 * Open by design: the accept-set lives in `runEngineFor`, so an unknown id passes
 * through unchanged and simply has no engine. That is why this can share
 * LANGUAGE_ALIASES with the closed enum in `@/lib/programmingLanguage` without
 * widening it.
 */
export function normalizeRunLang(lang?: string): string {
  const lowered = (lang ?? '').trim().toLowerCase();
  return LANGUAGE_ALIASES[lowered] ?? lowered;
}

/** Engine that can execute the language, or null when unsupported. */
export function runEngineFor(lang?: string): RunEngine | null {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'javascript') return 'worker';
  if (
    normalized === 'go' ||
    normalized === 'python' ||
    normalized === 'java' ||
    normalized === 'typescript'
  ) {
    return pistonLanguageConfigured(normalized) ? 'piston' : null;
  }
  return null;
}

export function unavailableExecutionReason(lang?: string): string {
  const normalized = normalizeRunLang(lang);
  const programmingLanguage = normalizeProgrammingLanguage(normalized);
  const label = programmingLanguage
    ? PROGRAMMING_LANGUAGE_LABELS[programmingLanguage]
    : normalized === 'typescript'
      ? 'TypeScript'
      : normalized || 'this language';
  return `Code execution for ${label} is unavailable here. You can still edit and study the solution.`;
}

/** Tooltip when Run is disabled for the current language. */
export function runDisabledReason(lang?: string): string {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'javascript') {
    return `Run your attempt (${chordHint('⌘⏎')})`;
  }
  if (
    (normalized === 'go' ||
      normalized === 'python' ||
      normalized === 'java' ||
      normalized === 'typescript') &&
    !pistonConfigured()
  ) {
    return unavailableExecutionReason(normalized);
  }
  if (
    (normalized === 'go' ||
      normalized === 'python' ||
      normalized === 'java' ||
      normalized === 'typescript') &&
    !pistonLanguageConfigured(normalized)
  ) {
    return unavailableExecutionReason(normalized);
  }
  return `Running ${lang ?? 'this language'} isn't supported yet`;
}

/** True when some engine can execute the language. */
export function runnableLang(lang?: string): boolean {
  return runEngineFor(lang) !== null;
}

/** One-line human tip when the snippet needs a harnessed entrypoint, or null. */
export function runWarning(code: string, lang?: string): string | null {
  const normalized = normalizeRunLang(lang);
  // Solution helpers have no program entrypoint — Edit & Run / Recall wrap them with
  // the shared harness and call the function using the JSON input field.
  if (normalized === 'go' && !/func\s+main\s*\(/.test(code)) {
    return 'No func main() — Run will call your function with the JSON input below.';
  }
  if (normalized === 'java' && !code.includes('static void main')) {
    return 'No static void main — Run will call your method with the JSON input below.';
  }
  return null;
}
