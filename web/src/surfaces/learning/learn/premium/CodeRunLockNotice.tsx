import { useEffect, useRef, useState } from 'react';
import {
  BugIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  LockIcon,
  SparklesIcon,
  TerminalIcon,
} from 'lucide-react';
import { track } from '@/lib/analytics/track';
import { cn } from '@/lib/utils/cn';
import { copyText } from '@/platform/clipboard';
import { periodPossessive } from '@/lib/run/runToken';
import {
  describeAllowance,
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { runQuotaResetLabel } from './useRunQuota';
import { LOCAL_CODE_RUN_COPY, useCodeRunAccess } from './useCodeRunAccess';

const DEBUG_PREVIEW_FRAMES = [
  {
    step: 1,
    label: 'Frame 1 · Init Window',
    line: 'left = 0, right = 0, seen = {}',
    locals: 'left: 0 · right: 0 · best: 0',
    delta: 'Allocated hash map; invariant window [0..0] valid',
  },
  {
    step: 2,
    label: 'Frame 2 · Invariant Shift',
    line: 'if s[right] in seen: left = max(left, seen[s[right]] + 1)',
    locals: 'left: 2 · right: 4 · best: 3',
    delta: 'Duplicate detected at idx 4 → advanced left pointer in O(1)',
  },
  {
    step: 3,
    label: 'Frame 3 · Verified Return',
    line: 'return best',
    locals: 'left: 2 · right: 7 · best: 5',
    delta: 'All 42 hidden judge cases passed · 4 ms · 2.1 MB',
  },
] as const;

export function CodeRunLockNotice({
  source,
  className,
  compact = false,
}: {
  source: string;
  className?: string;
  compact?: boolean;
}) {
  const access = useCodeRunAccess(source);
  const allowances = useRunAllowances(access.planId);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activeFrameIdx, setActiveFrameIdx] = useState(1);
  const [copiedCli, setCopiedCli] = useState(false);
  const visible = !access.allowed && !access.pending;
  const exhausted =
    !access.needsSignIn && access.quota.ready && access.quota.limit > 0 && access.quota.exhausted;
  const reason = access.needsSignIn ? 'sign-in' : exhausted ? 'quota' : 'plan';
  const lastTrackedReason = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) {
      lastTrackedReason.current = null;
      return;
    }
    const key = `${reason}:${access.needsSignIn ? 'no' : 'yes'}`;
    if (lastTrackedReason.current === key) return;
    lastTrackedReason.current = key;
    track('quota_wall_view', {
      origin: 'run',
      signed_in: access.needsSignIn ? 'no' : 'yes',
      feature: 'code_run',
    });
  }, [visible, reason, access.needsSignIn]);

  if (!visible) return null;
  const plan = access.planName;
  const isPro = access.quota.isPro;
  // The admin sets the run period (day, week, month or a one-off total);
  // "today" and "midnight UTC" only hold for a daily allowance.
  const daily = access.quota.period === 'day';
  const whose = periodPossessive(access.quota.period);
  const Whose = `${whose.charAt(0).toUpperCase()}${whose.slice(1)}`;
  const refill = runQuotaResetLabel(access.quota.resetsAt) ?? (daily ? 'at midnight UTC' : null);
  const paidLimits = paidRunLimitsPhrase(allowances);
  const freeRuns =
    allowances.freeRuns && allowances.freeRuns.limit !== 0
      ? describeAllowance(allowances.freeRuns, ['hosted run', 'hosted runs'])
      : null;
  const heading = access.needsSignIn
    ? 'Sign in to use hosted code execution'
    : exhausted
      ? isPro
        ? `${Whose} ${access.quota.limit} runs are used`
        : `${Whose} ${access.quota.limit} free ${access.quota.limit === 1 ? 'run is' : 'runs are'} used`
      : `Hosted code execution is included in ${plan}`;
  const body = access.needsSignIn
    ? `${freeRuns ? `Sign in for ${freeRuns}. ` : ''}${plan} includes ${paidLimits}. ${LOCAL_CODE_RUN_COPY}`
    : exhausted
      ? isPro
        ? `Your ${plan} ${daily ? 'daily ' : ''}allowance of ${access.quota.limit} hosted runs ${refill ? `refills ${refill}` : 'is used up'}.`
        : `${refill ? `Your allowance refills ${refill}. ` : ''}${plan} includes ${paidLimits}.`
      : `${plan} includes ${paidLimits} and verified submissions. ${LOCAL_CODE_RUN_COPY}`;
  const activeFrame = DEBUG_PREVIEW_FRAMES[activeFrameIdx] ?? DEBUG_PREVIEW_FRAMES[0];

  const handleCopyLocalCli = () => {
    const snippet =
      '# Run locally (Free & Open Source)\n# JS: node solution.js | Python: python3 solution.py | Go: go test ./...';
    void copyText(snippet).then((ok) => {
      if (ok) setCopiedCli(true);
    });
  };

  return (
    <div
      role="status"
      data-testid="code-run-lock"
      data-reason={access.needsSignIn ? 'sign-in' : exhausted ? 'quota' : 'plan'}
      className={cn(
        'flex flex-col gap-2.5 rounded-xl border border-edge bg-panel2/70 px-3.5 py-2.5',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <LockIcon className="h-4 w-4 shrink-0 text-ink3" aria-hidden />
        <div className="min-w-0 flex-[1_1_16rem]">
          <p className="text-[length:var(--fs-sm)] font-semibold text-ink">{heading}</p>
          {compact ? null : <p className="text-[length:var(--fs-xs)] text-ink3">{body}</p>}
          {access.quota.ready && access.quota.limit > 0 && !access.needsSignIn ? (
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-edge">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    exhausted ? 'bg-bad' : 'bg-accent',
                  )}
                  style={{
                    width: `${Math.min(100, Math.round((Math.max(0, access.quota.limit - access.quota.remaining) / access.quota.limit) * 100))}%`,
                  }}
                />
              </div>
              <span className="font-mono text-2xs text-ink3">
                {Math.max(0, access.quota.limit - access.quota.remaining)}/{access.quota.limit} runs
                used
              </span>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {!compact ? (
            <button
              type="button"
              tabIndex={0}
              data-testid="code-run-cloud-preview-toggle"
              aria-expanded={previewOpen}
              onClick={() => setPreviewOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-[length:var(--fs-xs)] font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
            >
              <EyeIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
              {previewOpen ? 'Hide cloud preview' : 'Preview cloud debug'}
            </button>
          ) : null}
          {!isPro || access.needsSignIn ? (
            <button
              type="button"
              tabIndex={0}
              onClick={() => access.requestRun()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
            >
              <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
              {access.needsSignIn ? 'Sign in' : `Get ${plan}`}
            </button>
          ) : null}
        </div>
      </div>

      {!compact && previewOpen ? (
        <div
          data-testid="code-run-cloud-preview"
          className="rounded-lg border border-edge/80 bg-panel/90 p-3 text-[length:var(--fs-xs)] space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <BugIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
              Interactive Time-Travel Debug &amp; Multi-Language Cloud Judge Preview
            </span>
            <span className="rounded bg-accent/15 px-2 py-0.5 font-mono text-2xs text-accent">
              Go · Python · Rust · Java · TS · C++
            </span>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Trace frames"
          >
            {DEBUG_PREVIEW_FRAMES.map((frame, idx) => (
              <button
                key={frame.step}
                type="button"
                tabIndex={0}
                aria-pressed={activeFrameIdx === idx}
                onClick={() => setActiveFrameIdx(idx)}
                className={cn(
                  'rounded-md border px-2 py-1 font-mono text-2xs transition',
                  activeFrameIdx === idx
                    ? 'border-accent bg-accent/15 font-semibold text-ink'
                    : 'border-edge bg-panel2/60 text-ink3 hover:text-ink',
                )}
              >
                {frame.label}
              </button>
            ))}
          </div>

          <div className="rounded-md border border-edge/70 bg-bg/80 p-2.5 font-mono text-2xs space-y-1">
            <div className="text-ink2">
              <span className="text-ink3">Line: </span>
              <code>{activeFrame.line}</code>
            </div>
            <div className="text-accent">
              <span className="text-ink3">Locals: </span>
              <span>{activeFrame.locals}</span>
            </div>
            <div className="text-good">
              <span className="text-ink3">Trace insight: </span>
              <span>{activeFrame.delta}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-2xs text-ink3">
            <span className="inline-flex items-center gap-1">
              <TerminalIcon className="h-3 w-3 text-ink3" aria-hidden />
              Open-source friendly: run JS in browser, copy for local CLI, or self-host via{' '}
              <code>make community-dev</code>.
            </span>
            <button
              type="button"
              tabIndex={0}
              data-testid="code-run-copy-local-cli"
              onClick={handleCopyLocalCli}
              className="inline-flex items-center gap-1 rounded border border-edge bg-panel2 px-2 py-1 font-medium text-ink2 hover:text-ink"
            >
              {copiedCli ? (
                <>
                  <CheckIcon className="h-3 w-3 text-good" aria-hidden />
                  Copied local CLI hint
                </>
              ) : (
                <>
                  <CopyIcon className="h-3 w-3" aria-hidden />
                  Copy local CLI hint
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
