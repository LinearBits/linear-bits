import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSectionHeader,
} from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { useRevealOnScroll, useSpotlightGlow } from './useStudioMotion';

interface SpeedRecallChallenge {
  readonly id: string;
  readonly label: string;
  readonly roomCue: string;
  readonly sceneImage: string;
  readonly sceneAlt: string;
  readonly prompt: string;
  readonly codeBefore: readonly string[];
  readonly codeAfter: readonly string[];
  readonly options: readonly {
    readonly code: string;
    readonly correct: boolean;
    readonly feedback: string;
  }[];
  readonly studioHref: string;
}

const SPEED_CHALLENGES: readonly SpeedRecallChallenge[] = [
  {
    id: 'binary-gate',
    label: 'Binary Search Gate',
    roomCue: 'Overflow-safe midpoint splits the sorted corridor cleanly in half.',
    sceneImage: '/assets/memory-language/guide/search-on-answer-v1.webp',
    sceneAlt: 'Search on answer memory room showing feasible vs infeasible threshold gate',
    prompt: 'Recall the lower-bound loop step when mid satisfies feasible(mid) == True:',
    codeBefore: [
      'lo, hi = 1, max_val',
      'while lo < hi:',
      '    mid = lo + (hi - lo) // 2',
      '    if feasible(mid):',
    ],
    codeAfter: ['    else:', '        lo = mid + 1'],
    options: [
      {
        code: '        hi = mid  # keep feasible boundary',
        correct: true,
        feedback: 'Exact — mid might be the minimum feasible answer, so keep it in [lo, hi].',
      },
      {
        code: '        hi = mid - 1',
        correct: false,
        feedback: 'Watch out — discarding mid skips the true minimum valid capacity.',
      },
    ],
    studioHref: '/learn/studio?item=prep-binary-search-koko-eating-bananas',
  },
  {
    id: 'sliding-window',
    label: 'Sliding Window Shrink',
    roomCue: 'Two-car train: advance right to expand, slide left until duplicate clears.',
    sceneImage: '/assets/typealong/array-windows-train-panels.webp',
    sceneAlt: 'Sliding window train story panels showing expanding and shrinking car bounds',
    prompt: 'Recall the invariant guard that repairs the window BEFORE adding s[r]:',
    codeBefore: ['seen: set[str] = set()', 'l = best = 0', 'for r, ch in enumerate(s):'],
    codeAfter: [
      '        seen.remove(s[l]); l += 1',
      '    seen.add(ch)',
      '    best = max(best, r - l + 1)',
    ],
    options: [
      {
        code: '    while ch in seen:',
        correct: true,
        feedback: 'Locked — shrinking with while removes all prefix chars until ch is unique.',
      },
      {
        code: '    if ch in seen:',
        correct: false,
        feedback: 'Bug caught — a single if leaves earlier chars before the duplicate inside seen.',
      },
    ],
    studioHref: '/learn/studio?item=longest-substring-without-repeating-characters',
  },
  {
    id: 'rolling-hash',
    label: 'Prefix Ledger Seed',
    roomCue: 'An empty ledger starts with one phantom zero reading at the origin.',
    sceneImage: '/assets/scene-book/subarray-k-empty-odometer.webp',
    sceneAlt: 'Subarray Sum Equals K odometer showing the initial zero-prefix marker',
    prompt: 'Recall the initialization line that counts subarrays beginning at index 0:',
    codeBefore: ['def subarray_sum(nums: list[int], k: int) -> int:'],
    codeAfter: [
      '    prefix = ans = 0',
      '    for x in nums:',
      '        prefix += x; ans += counts.get(prefix - k, 0)',
    ],
    options: [
      {
        code: '    counts = {0: 1}',
        correct: true,
        feedback: 'Exact — prefix - k == 0 hits that initial empty prefix once.',
      },
      {
        code: '    counts = {}',
        correct: false,
        feedback: 'Missed edge case — subarrays starting at index 0 get dropped without {0: 1}.',
      },
    ],
    studioHref: '/learn/studio?item=subarray-sum-equals-k',
  },
];

const CURVE_DAYS = [
  { day: 'Day 0', rote: 100, memory: 100 },
  { day: 'Day 1', rote: 56, memory: 96 },
  { day: 'Day 3', rote: 34, memory: 94 },
  { day: 'Day 7', rote: 21, memory: 95 },
  { day: 'Day 14', rote: 14, memory: 96 },
  { day: 'Day 30', rote: 9, memory: 97 },
] as const;

export function RecallEngineShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const [curveFocus, setCurveFocus] = useState<'memory' | 'rote'>('memory');
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pickedCode, setPickedCode] = useState<string | null>(null);
  const [lockedSeconds, setLockedSeconds] = useState<number | null>(null);
  const sectionReveal = useRevealOnScroll<HTMLElement>(0.12);
  const leftSpot = useSpotlightGlow();
  const rightSpot = useSpotlightGlow();

  const challenge = SPEED_CHALLENGES[challengeIdx] ?? SPEED_CHALLENGES[0]!;
  const pickedOption = challenge.options.find((o) => o.code === pickedCode) ?? null;

  useEffect(() => {
    if (startedAt === null || lockedSeconds !== null) return;
    const id = window.setInterval(() => {
      setElapsedSec((Date.now() - startedAt) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [startedAt, lockedSeconds]);

  const selectChallenge = (idx: number) => {
    setChallengeIdx(idx);
    setStartedAt(null);
    setElapsedSec(0);
    setPickedCode(null);
    setLockedSeconds(null);
  };

  const handlePickOption = (code: string, correct: boolean) => {
    const now = Date.now();
    const start = startedAt ?? now - 1400;
    if (startedAt === null) setStartedAt(start);
    setPickedCode(code);
    if (correct) {
      setLockedSeconds(Math.max(0.4, (now - start) / 1000));
    } else {
      setLockedSeconds(null);
    }
  };

  return (
    <section
      ref={sectionReveal.ref}
      id="recall-engine"
      data-revealed={sectionReveal.revealed ? 'true' : 'false'}
      className="lb-band lb-reveal-block"
      aria-labelledby="recall-engine-title"
    >
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="recall-engine-title"
          eyebrow="Never Forget · Recall in Seconds"
          title="Stop re-solving the same problem every three weeks"
          subtitle="Rote solutions decay as soon as syntax fades. Pairing a physical Memory Room with FSRS spaced active recall turns patterns into reflexes you reconstruct from a blank editor in seconds."
          action={
            <LandingLink
              href={viewer.canOpenDojo ? '/learn/dojo' : '/learn/studio'}
              className="lb-btn lb-btn--ghost lb-btn--sm"
            >
              <Flame className="size-3.5 text-accent" aria-hidden="true" />
              <span>{viewer.canOpenDojo ? 'Open Recall Dojos' : 'Open Code Studio'}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          }
        />

        <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          {/* Left: Interactive Forgetting Curve vs Memory Room + FSRS */}
          <div
            className="lb-card lb-spotlight-card flex flex-col justify-between gap-4 p-4 sm:p-5"
            onPointerMove={leftSpot.onPointerMove}
            onPointerLeave={leftSpot.onPointerLeave}
          >
            <span ref={leftSpot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
            <div className="relative z-[1] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    FSRS Retention Proof
                  </p>
                  <h3 className="text-base font-bold text-foreground">30-Day Recall Trajectory</h3>
                </div>
                <div
                  className="inline-flex rounded-md border border-border-default bg-surface-75 p-0.5"
                  role="group"
                  aria-label="Compare study curves"
                >
                  <button
                    type="button"
                    aria-pressed={curveFocus === 'memory'}
                    onClick={() => setCurveFocus('memory')}
                    className={cn(
                      'rounded border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                      curveFocus === 'memory'
                        ? 'border-border-brand bg-surface-100 font-semibold text-accent shadow-xs'
                        : 'border-transparent text-foreground-light hover:text-foreground',
                    )}
                  >
                    Memory Room + FSRS
                  </button>
                  <button
                    type="button"
                    aria-pressed={curveFocus === 'rote'}
                    onClick={() => setCurveFocus('rote')}
                    className={cn(
                      'rounded border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                      curveFocus === 'rote'
                        ? 'border-border-destructive bg-surface-100 font-semibold text-[var(--tint-coral)] shadow-xs'
                        : 'border-transparent text-foreground-light hover:text-foreground',
                    )}
                  >
                    Rote Grinding
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-border-default bg-surface-75 p-3">
                <svg
                  viewBox="0 0 420 185"
                  className="lb-curve-svg"
                  role="img"
                  aria-label="30-day recall chart comparing Memory Room plus FSRS at 97 percent against rote cramming dropping to 9 percent"
                >
                  {/* Grid lines */}
                  {[35, 75, 115, 150].map((y) => (
                    <line key={y} x1="40" y1={y} x2="395" y2={y} className="lb-curve-grid" />
                  ))}
                  <text x="6" y="39" className="lb-curve-label">
                    100%
                  </text>
                  <text x="12" y="79" className="lb-curve-label">
                    66%
                  </text>
                  <text x="12" y="119" className="lb-curve-label">
                    33%
                  </text>
                  <text x="18" y="154" className="lb-curve-label">
                    0%
                  </text>

                  {/* Rote curve */}
                  <path
                    d="M 48 35 C 96 84, 150 116, 224 134 T 386 144"
                    className={cn(
                      'lb-curve-path lb-curve-path--cram lb-curve-draw',
                      !sectionReveal.revealed && 'is-waiting',
                    )}
                    opacity={curveFocus === 'rote' ? 1 : 0.45}
                  />
                  {/* Memory Room + FSRS curve */}
                  <path
                    d="M 48 35 L 116 40 L 184 43 L 252 41 L 320 40 L 386 38"
                    className={cn(
                      'lb-curve-path lb-curve-path--memory lb-curve-draw',
                      !sectionReveal.revealed && 'is-waiting',
                    )}
                    opacity={curveFocus === 'memory' ? 1 : 0.4}
                  />

                  {CURVE_DAYS.map((pt, idx) => {
                    const x = 48 + idx * 67.6;
                    const y =
                      curveFocus === 'memory'
                        ? 35 + (100 - pt.memory) * 1.15
                        : 35 + (100 - pt.rote) * 1.15;
                    return (
                      <g key={pt.day}>
                        <circle
                          cx={x}
                          cy={y}
                          r={4}
                          fill={
                            curveFocus === 'memory' ? 'var(--tint-emerald)' : 'var(--tint-coral)'
                          }
                        />
                        <text x={x - 14} y={173} className="lb-curve-label">
                          {pt.day}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div
                  className={cn(
                    'rounded-lg border p-2.5 text-xs',
                    curveFocus === 'memory'
                      ? 'border-border-brand bg-accent/10'
                      : 'border-border-default bg-surface-75',
                  )}
                >
                  <p className="font-semibold text-foreground tabular-nums">
                    <ShieldCheck className="mr-1 inline size-3.5 text-accent" aria-hidden="true" />
                    Memory + FSRS · 97%
                  </p>
                  <p className="mt-0.5 text-[11px] text-foreground-light">
                    Scene cue unlocks the invariant in seconds; spaced reviews lock the code lines.
                  </p>
                </div>
                <div
                  className={cn(
                    'rounded-lg border p-2.5 text-xs',
                    curveFocus === 'rote'
                      ? 'border-border-destructive bg-[var(--tint-coral-bg)]'
                      : 'border-border-default bg-surface-75',
                  )}
                >
                  <p className="font-semibold text-foreground tabular-nums">
                    <Clock
                      className="mr-1 inline size-3.5 text-[var(--tint-coral)]"
                      aria-hidden="true"
                    />
                    Rote Cramming · 9%
                  </p>
                  <p className="mt-0.5 text-[11px] text-foreground-light">
                    Looks familiar when reading, blanks out when the IDE is empty.
                  </p>
                </div>
              </div>

              {/* Compact FSRS checkpoint breakdown to ground the chart & balance column height */}
              <div className="space-y-2 rounded-lg border border-border-default bg-surface-75 p-3">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-foreground-lighter">
                  <span>Recall Checkpoints</span>
                  <span className="text-foreground-light">FSRS vs Rote</span>
                </div>
                {[
                  { label: 'Day 1', memory: 96, rote: 56 },
                  { label: 'Day 7', memory: 95, rote: 21 },
                  { label: 'Day 30', memory: 97, rote: 9 },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-2.5 text-[11px] font-mono tabular-nums"
                  >
                    <span className="text-foreground-light">{row.label}</span>
                    <div className="space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-200">
                        <div
                          className={cn(
                            'lb-bar-fill h-full rounded-full bg-[var(--tint-emerald)]',
                            !sectionReveal.revealed && 'is-waiting',
                          )}
                          style={{ width: `${row.memory}%` }}
                        />
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-200">
                        <div
                          className={cn(
                            'lb-bar-fill h-full rounded-full bg-[var(--tint-coral)]/80',
                            !sectionReveal.revealed && 'is-waiting',
                          )}
                          style={{ width: `${row.rote}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-end text-foreground-light">
                      <strong className="text-[var(--tint-emerald)]">{row.memory}%</strong> /{' '}
                      <span className="text-[var(--tint-coral)]">{row.rote}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <span className="text-foreground-lighter">
                FSRS adaptive review scheduling built in
              </span>
              <LandingLink
                href="/learn/studio"
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Practice blank-editor recall</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </LandingLink>
            </div>
          </div>

          {/* Right: Live "Recall in Seconds" Speed Challenge */}
          <div
            className="lb-card lb-spotlight-card flex flex-col justify-between gap-3.5 p-4 sm:p-5"
            onPointerMove={rightSpot.onPointerMove}
            onPointerLeave={rightSpot.onPointerLeave}
          >
            <span ref={rightSpot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
            <div className="relative z-[1] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    <Timer className="size-3.5" aria-hidden="true" />
                    <span>Live Drill · Recall in Seconds</span>
                  </p>
                  <h3 className="text-base font-bold text-foreground">
                    Spot the scene clue &amp; lock the missing line
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'rounded-md border border-border-brand/50 bg-surface-75 px-2.5 py-1 font-mono text-xs font-bold text-accent tabular-nums',
                      startedAt !== null && lockedSeconds === null && 'lb-timer-live',
                    )}
                    aria-label="Recall timer"
                  >
                    {lockedSeconds !== null
                      ? `${lockedSeconds.toFixed(1)}s`
                      : startedAt !== null
                        ? `${elapsedSec.toFixed(1)}s`
                        : '0.0s'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStartedAt(Date.now());
                      setElapsedSec(0);
                      setPickedCode(null);
                      setLockedSeconds(null);
                    }}
                    className="lb-btn lb-btn--ghost lb-btn--sm"
                    aria-label="Restart recall timer"
                  >
                    {startedAt ? (
                      <RefreshCw className="size-3" aria-hidden="true" />
                    ) : (
                      <Play className="size-3" aria-hidden="true" />
                    )}
                    <span>{startedAt ? 'Reset' : 'Start clock'}</span>
                  </button>
                </div>
              </div>

              {/* Challenge selector */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Recall drills">
                {SPEED_CHALLENGES.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={idx === challengeIdx}
                    onClick={() => selectChallenge(idx)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                      idx === challengeIdx
                        ? 'border-border-brand bg-accent/14 font-semibold text-foreground'
                        : 'border-border-default bg-surface-75 text-foreground-light hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Visual Cue Strip */}
              <div className="flex items-center gap-3 rounded-lg border border-border-default bg-surface-75 p-2.5">
                <img
                  src={challenge.sceneImage}
                  alt={challenge.sceneAlt}
                  width={120}
                  height={75}
                  loading="lazy"
                  decoding="async"
                  className="h-14 w-24 shrink-0 rounded border border-border-default object-cover"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-[10px] font-semibold uppercase text-accent">
                    Memory Room Cue
                  </p>
                  <p className="lb-hand-note text-xs text-foreground">“{challenge.roomCue}”</p>
                </div>
              </div>

              <p className="text-xs font-semibold text-foreground">{challenge.prompt}</p>

              {/* Code Reconstruction Box */}
              <div className="lb-code-panel py-2">
                {challenge.codeBefore.map((line, idx) => (
                  <div key={line} className="lb-code-line">
                    <span className="lb-code-line__num">{idx + 1}</span>
                    <code>
                      <HighlightedCodeLine code={line} lang="python" />
                    </code>
                  </div>
                ))}
                <div
                  className={cn(
                    'mx-2 my-1 rounded border px-2 py-1 font-mono text-[11.5px] whitespace-pre overflow-x-auto',
                    pickedOption?.correct
                      ? 'border-border-brand bg-accent/15'
                      : 'border-dashed border-border-brand bg-surface-100',
                  )}
                >
                  <code>
                    <HighlightedCodeLine
                      code={
                        pickedOption ? pickedOption.code : '        # Recall invariant line below…'
                      }
                      lang="python"
                    />
                  </code>
                </div>
                {challenge.codeAfter.map((line, idx) => (
                  <div key={line} className="lb-code-line">
                    <span className="lb-code-line__num">
                      {challenge.codeBefore.length + 2 + idx}
                    </span>
                    <code>
                      <HighlightedCodeLine code={line} lang="python" />
                    </code>
                  </div>
                ))}
              </div>

              <div className="grid gap-1.5">
                {challenge.options.map((opt) => {
                  const selected = pickedCode === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      aria-label={`${opt.code.trim()} — ${selected ? (opt.correct ? 'Recalled' : 'Retry') : 'Pick'}`}
                      onClick={() => handlePickOption(opt.code, opt.correct)}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-start font-mono text-xs transition-colors cursor-pointer',
                        selected
                          ? opt.correct
                            ? 'border-border-brand bg-accent/14 font-semibold text-foreground'
                            : 'border-border-warning bg-warning-500/12 text-foreground'
                          : 'border-border-default bg-surface-75 text-foreground hover:bg-surface-200',
                      )}
                    >
                      <code className="min-w-0 overflow-x-auto whitespace-pre">
                        <HighlightedCodeLine code={opt.code.trim()} lang="python" />
                      </code>
                      <span className="shrink-0 font-sans text-[11px] text-foreground-lighter">
                        {selected ? (opt.correct ? 'Recalled' : 'Retry') : 'Pick'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {pickedOption && (
                <LandingFeedbackBadge tone={pickedOption.correct ? 'success' : 'warn'}>
                  {pickedOption.correct && lockedSeconds !== null
                    ? `Recalled in ${lockedSeconds.toFixed(1)}s — ${pickedOption.feedback}`
                    : pickedOption.feedback}
                </LandingFeedbackBadge>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <span className="inline-flex items-center gap-1 text-foreground-lighter">
                <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
                <span>Next step in Studio: full blank-editor execution</span>
              </span>
              <LandingLink
                href={challenge.studioHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Run in Code Studio</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </LandingLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
