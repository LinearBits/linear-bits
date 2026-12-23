import { useId, useState, type KeyboardEvent } from 'react';
import {
  ArrowRightIcon,
  BrainIcon,
  Code2Icon,
  EyeIcon,
  EyeOffIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { FREE_ROOM_HREF } from '@/surfaces/account/onboarding/freeRoom';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import { LandingFeedbackBadge, LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { HERO_COPY, type HeroVariant } from './heroCopy';
import { HOME_HREFS } from './homeContent';
import './home.css';

type StageStep = 'anchor' | 'trace' | 'recall';

interface DemoStepFrame {
  label: string;
  cells: readonly string[];
  activeIdx: number;
  stateSummary: string;
}

interface HeroPatternDemo {
  id: 'two-sum' | 'bfs' | 'two-ptr';
  tabLabel: string;
  patternTag: string;
  roomTitle: string;
  image: string;
  imageAlt: string;
  constraintQuestion: string;
  invariantRule: string;
  traceFrames: readonly DemoStepFrame[];
  codeLines: readonly string[];
  invariantLineIndex: number;
  recallOptions: readonly { label: string; correct: boolean; feedback: string }[];
  roomHref: string;
}

const DEMO_PATTERNS: readonly HeroPatternDemo[] = [
  {
    id: 'two-sum',
    tabLabel: 'Two Sum',
    patternTag: 'Hash map',
    roomTitle: 'The Shared Cabinet',
    image: '/assets/landing/two-sum-cabinet-720.webp',
    imageAlt: 'A cabinet with labeled drawers for numbers you have already seen',
    constraintQuestion: 'How can you find a pair in one pass without reusing an index?',
    invariantRule:
      'Think of the cabinet as a hash map. For each x, look up target − x before storing x and its index.',
    traceFrames: [
      {
        label: 'Index 0 · Store 2',
        cells: ['[2]', '7', '11', '15'],
        activeIdx: 0,
        stateSummary: '9 − 2 = 7. Not in the cabinet yet, so file 2 at index 0.',
      },
      {
        label: 'Index 1 · Check 7',
        cells: ['2', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: '9 − 7 = 2. Found index 0 in the cabinet! Return [0, 1].',
      },
    ],
    codeLines: [
      'def two_sum(nums: list[int], target: int) -> list[int]:',
      '    seen: dict[int, int] = {}',
      '    for i, x in enumerate(nums):',
      '        need = target - x',
      '        if need in seen:',
      '            return [seen[need], i]',
      '        seen[x] = i',
    ],
    invariantLineIndex: 3,
    recallOptions: [
      {
        label: 'Check (target - x) in seen first',
        correct: true,
        feedback: 'Correct — looking up before filing guarantees distinct indices.',
      },
      {
        label: 'Store seen[x] = i first',
        correct: false,
        feedback: 'Try again — storing first could match x with itself when 2x = target.',
      },
    ],
    roomHref: HOME_HREFS.roomForFreeProblem,
  },
  {
    id: 'bfs',
    tabLabel: 'Level order',
    patternTag: 'BFS',
    roomTitle: 'Gigabyte’s Ripples',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    imageAlt: 'Ripples spread outward, one ring for each level of the tree',
    constraintQuestion: 'How do you visit exactly one level of a tree at a time?',
    invariantRule:
      'Snapshot len(q) at the start of each level and pop only that many nodes so children wait for the next ring.',
    traceFrames: [
      {
        label: 'Level 0 · Root 3',
        cells: ['[3]', '9', '20', '15'],
        activeIdx: 0,
        stateSummary: 'Queue size 1 → visit 3 and enqueue children 9 and 20.',
      },
      {
        label: 'Level 1 · Ring [9, 20]',
        cells: ['3', '[9]', '[20]', '15'],
        activeIdx: 2,
        stateSummary: 'Queue size 2 → process both, leaving 15 for level 2.',
      },
    ],
    codeLines: [
      'def level_order(root):',
      '    q, levels = deque([root]), []',
      '    while q:',
      '        size = len(q)',
      '        level = [pop_and_enqueue(q) for _ in range(size)]',
      '        levels.append(level)',
      '    return levels',
    ],
    invariantLineIndex: 3,
    recallOptions: [
      {
        label: 'Snapshot size = len(q) before looping',
        correct: true,
        feedback: 'Correct — fixing size keeps newly enqueued children in the next level.',
      },
      {
        label: 'Loop while q without capturing size',
        correct: false,
        feedback: 'Try again — without a level boundary, children mix into the current level.',
      },
    ],
    roomHref: HOME_HREFS.rooms,
  },
  {
    id: 'two-ptr',
    tabLabel: 'Two Sum II',
    patternTag: 'Two pointers',
    roomTitle: 'The Caliper Bench',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
    imageAlt: 'Two calipers move inward from opposite ends of a sorted row',
    constraintQuestion: 'Which pointer should move when the current sum is too high?',
    invariantRule:
      'Because the array is sorted, move right inward to lower the sum or left inward to raise it.',
    traceFrames: [
      {
        label: 'L=0, R=3 · 2 + 15 = 17',
        cells: ['L:2', '7', '11', 'R:15'],
        activeIdx: 3,
        stateSummary: '17 > 9 → slide the right caliper left.',
      },
      {
        label: 'L=0, R=1 · 2 + 7 = 9',
        cells: ['L:2', 'R:7', '11', '15'],
        activeIdx: 1,
        stateSummary: 'Exact match! Return 1-indexed [1, 2].',
      },
    ],
    codeLines: [
      'def two_sum_sorted(nums: list[int], target: int) -> list[int]:',
      '    left, right = 0, len(nums) - 1',
      '    while left < right:',
      '        total = nums[left] + nums[right]',
      '        if total == target: return [left + 1, right + 1]',
      '        if total < target: left += 1',
      '        else: right -= 1',
    ],
    invariantLineIndex: 5,
    recallOptions: [
      {
        label: 'Decrement right when total > target',
        correct: true,
        feedback: 'Correct — moving right inward decreases the sum deterministically.',
      },
      {
        label: 'Increment left when total > target',
        correct: false,
        feedback: 'Try again — moving left right on a sorted array makes the sum even larger.',
      },
    ],
    roomHref: HOME_HREFS.rooms,
  },
];

export interface HomeHeroProps {
  readonly variant: HeroVariant;
  readonly viewer: LandingViewerState;
  readonly onStartFreeRoom: () => void;
  readonly onContinue: () => void;
  readonly onBrowse: () => void;
  readonly onExploreCity?: () => void;
}

export function HomeHero({
  variant,
  viewer,
  onStartFreeRoom,
  onContinue,
  onBrowse,
  onExploreCity,
}: HomeHeroProps) {
  const copy = HERO_COPY[variant];
  const titleId = useId();
  const panelId = useId();
  const [patternIdx, setPatternIdx] = useState(0);
  const [stageStep, setStageStep] = useState<StageStep>('anchor');
  const [traceIdx, setTraceIdx] = useState(0);
  const [recallMasked, setRecallMasked] = useState(true);
  const [recallPick, setRecallPick] = useState<number | null>(null);

  const activePattern = DEMO_PATTERNS[patternIdx] ?? DEMO_PATTERNS[0]!;
  const activeFrame = activePattern.traceFrames[traceIdx] ?? activePattern.traceFrames[0]!;
  const pickedOption = recallPick !== null ? activePattern.recallOptions[recallPick] : null;

  const selectPattern = (index: number) => {
    setPatternIdx(index);
    setTraceIdx(0);
    setRecallPick(null);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % DEMO_PATTERNS.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + DEMO_PATTERNS.length) % DEMO_PATTERNS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = DEMO_PATTERNS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectPattern(nextIndex);
  };

  return (
    <section
      className="lb-band lb-band--hero"
      aria-labelledby={titleId}
      data-hero-variant={variant}
    >
      <div className="lb-landing__container lb-hero-grid">
        <div>
          <p className="lb-eyebrow">
            <BrainIcon className="size-3.5" aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </p>
          <h1 id={titleId} className="lb-hero-title">
            {copy.headlinePrefix} <span className="lb-hero-accent">{copy.headlineEmphasis}</span>
          </h1>
          <p className="lb-hero-lede">{copy.subcopy}</p>

          <div className="lb-hero-actions">
            {viewer.loading ? (
              <span className="lb-header__skeleton h-10 w-40" aria-hidden="true" />
            ) : viewer.signedIn ? (
              <>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={onContinue}
                  className="lb-btn lb-btn--primary"
                >
                  <span>
                    {viewer.continueItem
                      ? `Continue ${viewer.continueItem.title}`
                      : 'Open My Learning'}
                  </span>
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </button>
                <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost">
                  Browse Courses
                </LandingLink>
                <LandingLink href={viewer.animationHref} className="lb-btn lb-btn--subtle">
                  Animation Hub →
                </LandingLink>
              </>
            ) : (
              <>
                <LandingLink
                  href={FREE_ROOM_HREF}
                  onClick={onStartFreeRoom}
                  className="lb-btn lb-btn--primary"
                >
                  <span>{PRIMARY_CTA}</span>
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </LandingLink>
                {viewer.canOpenMemoryLanguage && onExploreCity ? (
                  <LandingLink
                    href={HOME_HREFS.city}
                    onClick={onExploreCity}
                    className="lb-btn lb-btn--ghost"
                  >
                    <SparklesIcon className="size-4" aria-hidden="true" />
                    <span>Explore BigO City</span>
                  </LandingLink>
                ) : (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={onBrowse}
                    className="lb-btn lb-btn--ghost"
                  >
                    Browse problems
                  </button>
                )}
              </>
            )}
          </div>

          {!viewer.loading && !viewer.signedIn && (
            <p className="lb-hero-fine">Try Two Sum free. No credit card required.</p>
          )}
        </div>

        {/* Interactive Memorize -> Animate -> Recall stage with live feedback */}
        <div className="lb-stage" aria-label="Try a coding pattern">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-muted bg-surface-75 px-3.5 py-2.5">
            <div
              className="flex flex-wrap gap-1"
              role="tablist"
              aria-label="Sample interview patterns"
            >
              {DEMO_PATTERNS.map((pattern, index) => {
                const selected = index === patternIdx;
                return (
                  <button
                    key={pattern.id}
                    type="button"
                    role="tab"
                    tabIndex={selected ? 0 : -1}
                    aria-selected={selected}
                    aria-controls={panelId}
                    onClick={() => selectPattern(index)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      selected
                        ? 'border-border-default bg-surface-100 font-semibold text-foreground'
                        : 'border-transparent text-foreground-light hover:text-foreground',
                    )}
                  >
                    {pattern.tabLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-1" role="group" aria-label="Practice steps">
              {(
                [
                  { id: 'anchor', label: '1. Room', icon: BrainIcon },
                  { id: 'trace', label: '2. Trace', icon: PlayIcon },
                  { id: 'recall', label: '3. Recall', icon: Code2Icon },
                ] as const
              ).map((step) => {
                const StepIcon = step.icon;
                const active = stageStep === step.id;
                return (
                  <button
                    tabIndex={0}
                    key={step.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStageStep(step.id)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-border-brand bg-surface-100 text-accent'
                        : 'border-transparent text-foreground-light hover:text-foreground',
                    )}
                  >
                    <StepIcon className="size-3" aria-hidden="true" />
                    <span>{step.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div id={panelId} role="tabpanel" className="p-4 space-y-3">
            {stageStep === 'anchor' && (
              <div className="grid gap-3 sm:grid-cols-[0.95fr_1.05fr] sm:items-center">
                <div className="relative overflow-hidden rounded-lg border border-border-default bg-surface-75 aspect-[16/10]">
                  <img
                    src={activePattern.image}
                    alt={activePattern.imageAlt}
                    width={720}
                    height={450}
                    loading="eager"
                    decoding="async"
                    className={cn(
                      'h-full w-full object-cover',
                      activePattern.id === 'bfs' && 'scale-[1.22] origin-[100%_55%]',
                    )}
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-neutral-950/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {activePattern.roomTitle}
                  </span>
                </div>
                <div className="space-y-2">
                  <p
                    className={cn(
                      'lb-tint-pill text-[11px] font-semibold uppercase tracking-wide',
                      activePattern.id === 'two-sum'
                        ? 'lb-tint-pill--emerald'
                        : activePattern.id === 'bfs'
                          ? 'lb-tint-pill--sky'
                          : 'lb-tint-pill--violet',
                    )}
                  >
                    {activePattern.patternTag}
                  </p>
                  <p className="text-xs font-semibold text-foreground">
                    {activePattern.constraintQuestion}
                  </p>
                  <p className="text-xs leading-relaxed text-foreground-light">
                    {activePattern.invariantRule}
                  </p>
                </div>
              </div>
            )}

            {stageStep === 'trace' && (
              <div className="space-y-3 rounded-lg border border-border-default bg-surface-75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-foreground">{activeFrame.label}</strong>
                  <div className="flex items-center gap-1.5">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() =>
                        setTraceIdx((prev) => (prev + 1) % activePattern.traceFrames.length)
                      }
                      className="lb-btn lb-btn--primary lb-btn--sm"
                    >
                      <PlayIcon className="size-3" aria-hidden="true" />
                      Next step
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Reset trace"
                      onClick={() => setTraceIdx(0)}
                      className="lb-btn lb-btn--ghost lb-btn--sm"
                    >
                      <RotateCcwIcon className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2" role="list" aria-label="Algorithm state">
                  {activeFrame.cells.map((cell, idx) => (
                    <span
                      key={`${cell}-${idx}`}
                      role="listitem"
                      className={cn(
                        'flex-1 rounded-md border py-2 text-center font-mono text-xs font-semibold',
                        idx === activeFrame.activeIdx
                          ? 'border-border-brand bg-surface-100 text-foreground'
                          : 'border-border-muted bg-studio text-foreground-light',
                      )}
                    >
                      {cell}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-foreground-light">{activeFrame.stateSummary}</p>
              </div>
            )}

            {stageStep === 'recall' && (
              <div className="space-y-2.5">
                <div className="grid gap-2 sm:grid-cols-2">
                  {activePattern.recallOptions.map((opt, idx) => (
                    <button
                      tabIndex={0}
                      key={opt.label}
                      type="button"
                      aria-pressed={recallPick === idx}
                      onClick={() => setRecallPick(idx)}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                        recallPick === idx
                          ? opt.correct
                            ? 'border-border-brand bg-surface-100 text-foreground'
                            : 'border-border-warning bg-surface-100 text-foreground'
                          : 'border-border-default bg-surface-75 text-foreground-light hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {pickedOption && (
                  <LandingFeedbackBadge tone={pickedOption.correct ? 'success' : 'warn'}>
                    {pickedOption.feedback}
                  </LandingFeedbackBadge>
                )}

                <div className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-foreground-light">
                    <span>Reference code</span>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setRecallMasked((was) => !was)}
                      className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                    >
                      {recallMasked ? (
                        <>
                          <EyeIcon className="size-3" aria-hidden="true" /> Reveal key line
                        </>
                      ) : (
                        <>
                          <EyeOffIcon className="size-3" aria-hidden="true" /> Hide key line
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="lb-code-panel overflow-x-auto px-2 py-2 font-mono text-[11.5px] leading-relaxed">
                    <code>
                      {activePattern.codeLines.map((line, lineIdx) => {
                        const isInvariant = lineIdx === activePattern.invariantLineIndex;
                        const displayLine =
                          isInvariant && recallMasked
                            ? '        # Fill in the invariant line'
                            : line;
                        return (
                          <span
                            key={lineIdx}
                            className={cn(
                              'block px-1',
                              isInvariant &&
                                'border-s-2 border-accent bg-[var(--code-highlight-bg)]',
                            )}
                          >
                            <HighlightedCodeLine code={displayLine} lang="python" />
                          </span>
                        );
                      })}
                    </code>
                  </pre>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-2.5 text-xs">
              <span className="text-foreground-lighter">
                Try Room → Trace → Recall for immediate feedback
              </span>
              <LandingLink
                href={activePattern.roomHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                {activePattern.id === 'two-sum' ? 'Open the Two Sum room' : 'Browse Memory Rooms'}
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
