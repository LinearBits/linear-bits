import { useState } from 'react';
import { ArrowRight, Brain, Clapperboard, Code2, Play, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSegmentedTabs,
} from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

type PatternId = 'two-sum' | 'two-pointers' | 'bfs' | 'backtracking';
type WorkbenchMode = 'room' | 'trace' | 'recall';

interface TraceFrame {
  readonly label: string;
  readonly cells: readonly string[];
  readonly activeIndices: readonly number[];
  readonly watch: string;
  readonly note: string;
}

interface RecallOption {
  readonly code: string;
  readonly correct: boolean;
  readonly feedback: string;
}

interface WorkbenchPattern {
  readonly id: PatternId;
  readonly tabLabel: string;
  readonly complexity: string;
  readonly roomName: string;
  readonly image: string;
  readonly imageAlt: string;
  readonly paradox: string;
  readonly invariant: string;
  readonly studioHref: string;
  readonly frames: readonly TraceFrame[];
  readonly codeBefore: readonly string[];
  readonly codeAfter: readonly string[];
  readonly options: readonly RecallOption[];
}

const PATTERNS: readonly WorkbenchPattern[] = [
  {
    id: 'two-sum',
    tabLabel: 'Hash Map',
    complexity: 'O(n) time · O(n) space',
    roomName: 'The Shared Cabinet · Two Sum',
    image: '/assets/landing/two-sum-cabinet-720.webp',
    imageAlt: 'Two Sum Shared Cabinet memory room with indexed drawers for previously seen numbers',
    paradox:
      'Why do brute-force pairs hit O(n²), and why does pre-filling a map risk pairing an element with itself?',
    invariant:
      'Check the cabinet for (target − x) BEFORE filing x at index i—single pass, distinct indices guaranteed.',
    studioHref: '/learn/studio?item=prep-arrays-two-sum',
    frames: [
      {
        label: 'i = 0 · x = 2 (target 9)',
        cells: ['2', '7', '11', '15'],
        activeIndices: [0],
        watch: 'seen = {} → need 7 (miss) → seen[2] = 0',
        note: '7 is not in seen yet. Record value 2 → index 0.',
      },
      {
        label: 'i = 1 · x = 7 (target 9)',
        cells: ['2', '7', '11', '15'],
        activeIndices: [0, 1],
        watch: 'seen = {2: 0} → need 2 (hit @ 0!) → return [0, 1]',
        note: 'Complement 2 exists at index 0. Return [0, 1] immediately.',
      },
    ],
    codeBefore: [
      'def two_sum(nums: list[int], target: int) -> list[int]:',
      '    seen: dict[int, int] = {}',
      '    for i, x in enumerate(nums):',
    ],
    codeAfter: ['            return [seen[target - x], i]', '        seen[x] = i', '    return []'],
    options: [
      {
        code: 'if (target - x) in seen:',
        correct: true,
        feedback:
          'Correct — querying complement before insertion guarantees O(n) time and distinct indices.',
      },
      {
        code: 'seen[x] = i; if (target - x) in seen:',
        correct: false,
        feedback: 'Bug caught — inserting first matches x with itself whenever 2 * x == target.',
      },
    ],
  },
  {
    id: 'two-pointers',
    tabLabel: 'Two Pointers',
    complexity: 'O(n) time · O(1) space',
    roomName: 'Sorted Caliper Hall · Pair Sum',
    image: '/assets/landing/hero-two-pointers-hall.webp',
    imageAlt: 'Two Pointers Hall memory room with a sorted rod rack and brass caliper jaws',
    paradox:
      'How do you eliminate an entire row or column of candidate pairs with every single comparison?',
    invariant:
      'When sorted: sum > target discards R forever (decrement R); sum < target discards L forever (increment L).',
    studioHref: '/learn/studio?item=two-sum-sorted',
    frames: [
      {
        label: 'L = 0, R = 3 · 1 + 12 = 13 > 9',
        cells: ['1', '3', '6', '12'],
        activeIndices: [0, 3],
        watch: 'sum = 13 > 9 → 12 is too large even with min(L) → R -= 1',
        note: 'Sum exceeds 9; move right caliper inward to index 2.',
      },
      {
        label: 'L = 1, R = 2 · 3 + 6 = 9 == 9',
        cells: ['1', '3', '6', '12'],
        activeIndices: [1, 2],
        watch: 'sum = 9 == target → invariant converged → return [1, 2]',
        note: 'Exact target hit in O(1) extra memory.',
      },
    ],
    codeBefore: [
      'def pair_sorted(nums: list[int], target: int) -> list[int]:',
      '    left, right = 0, len(nums) - 1',
      '    while left < right:',
      '        s = nums[left] + nums[right]',
      '        if s == target: return [left, right]',
    ],
    codeAfter: ['        else: right -= 1', '    return []'],
    options: [
      {
        code: 'elif s < target: left += 1',
        correct: true,
        feedback:
          'Correct — only advancing left can raise the sum monotonically without skipping valid pairs.',
      },
      {
        code: 'elif s < target: right -= 1',
        correct: false,
        feedback: 'Bug caught — shrinking right lowers an already-small sum and misses the answer.',
      },
    ],
  },
  {
    id: 'bfs',
    tabLabel: 'BFS Queue',
    complexity: 'O(V + E) time · O(W) space',
    roomName: 'Gigabyte’s Ripples · Level Order',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    imageAlt: 'Gigabyte Ripples memory room showing concentric level-order rings',
    paradox: 'How do you stop newly enqueued children from leaking into the current depth ring?',
    invariant:
      'Freeze ring_size = len(queue) at the top of each outer loop and pop exactly ring_size nodes.',
    studioHref: '/learn/memory',
    frames: [
      {
        label: 'Depth 0 · Freeze ring_size = 1',
        cells: ['3', '9', '20', '15'],
        activeIndices: [0],
        watch: 'pop [3] → push children [9, 20] for next ring',
        note: 'Snapshot size 1 isolates root 3 from its children.',
      },
      {
        label: 'Depth 1 · Freeze ring_size = 2',
        cells: ['3', '9', '20', '15'],
        activeIndices: [1, 2],
        watch: 'pop [9, 20] → push [15] for depth 2',
        note: 'Exact ring [9, 20] emitted; 15 waits cleanly for depth 2.',
      },
    ],
    codeBefore: ['while queue:', '    ring: list[int] = []'],
    codeAfter: [
      '        node = queue.popleft()',
      '        ring.append(node.val)',
      '        for child in (node.left, node.right):',
      '            if child: queue.append(child)',
    ],
    options: [
      {
        code: 'for _ in range(len(queue)):',
        correct: true,
        feedback:
          'Correct — range(len(queue)) snapshots the frontier width once before children are appended.',
      },
      {
        code: 'while len(queue) > 0:',
        correct: false,
        feedback:
          'Bug caught — draining until empty collapses every depth level into one flat list.',
      },
    ],
  },
  {
    id: 'backtracking',
    tabLabel: 'Backtracking',
    complexity: 'O(n · 2ⁿ) time · O(n) stack',
    roomName: 'Decision Quest · Choose / Explore / Undo',
    image: '/assets/landing/hero-backtracking-quest.webp',
    imageAlt: 'Backtracking quest room illustrating branching choices and clean state undo',
    paradox: 'Why do sibling branches corrupt each other when sharing a single mutable path array?',
    invariant:
      'Every path.append(choice) before recursion MUST pair with path.pop() on return—state returns identical.',
    studioHref: '/learn/dojo',
    frames: [
      {
        label: 'Choose 1 → Choose 2',
        cells: ['[ ]', '[1]', '[1,2]', '[2]'],
        activeIndices: [1, 2],
        watch: 'path = [1, 2] → snapshot recorded to output',
        note: 'Descend left branch and copy snapshot path[:].',
      },
      {
        label: 'Undo 2 & 1 → Explore [2]',
        cells: ['[ ]', '[1]', '[1,2]', '[2]'],
        activeIndices: [3],
        watch: 'path.pop() restores [] → clean branch [2]',
        note: 'Popping restores exact parent invariant for sibling branch.',
      },
    ],
    codeBefore: [
      'def dfs(idx: int) -> None:',
      '    if idx == len(nums):',
      '        out.append(path[:]); return',
      '    path.append(nums[idx])',
      '    dfs(idx + 1)',
    ],
    codeAfter: ['    dfs(idx + 1)'],
    options: [
      {
        code: 'path.pop()  # restore parent invariant',
        correct: true,
        feedback:
          'Correct — symmetric pop() keeps O(n) auxiliary space and uncorrupted sibling branches.',
      },
      {
        code: 'path.clear()  # reset path list',
        correct: false,
        feedback:
          'Bug caught — clearing wipes ancestor choices still active higher on the call stack.',
      },
    ],
  },
];

const PATTERN_TABS = PATTERNS.map((p) => ({
  id: p.id,
  label: p.tabLabel,
}));

export function PlatformInteractiveStage({ viewer }: { readonly viewer: LandingViewerState }) {
  const [patternId, setPatternId] = useState<PatternId>('two-sum');
  const [mode, setMode] = useState<WorkbenchMode>('room');
  const [frameIdx, setFrameIdx] = useState(0);
  const [pickedCode, setPickedCode] = useState<string | null>(null);

  const pattern = PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0]!;
  const studioHref =
    pattern.studioHref === '/learn/memory' && !viewer.canOpenMemoryLanguage
      ? '/learn/map/algorithms'
      : pattern.studioHref === '/learn/dojo' && !viewer.canOpenDojo
        ? '/learn/map/algorithms'
        : pattern.studioHref;
  const frame = pattern.frames[frameIdx % pattern.frames.length] ?? pattern.frames[0]!;
  const pickedOption = pattern.options.find((o) => o.code === pickedCode) ?? null;

  const selectPattern = (next: PatternId) => {
    setPatternId(next);
    setFrameIdx(0);
    setPickedCode(null);
  };

  return (
    <div className="lb-stage" data-testid="studio-memory-workbench">
      {/* Studio IDE Window Top Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-surface-75 px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span className="inline-block size-2 rounded-full bg-accent" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold text-foreground">
            Memory-First Workbench
          </span>
        </div>
        <span className="rounded border border-border-default bg-surface-100 px-2 py-0.5 font-mono text-[10px] text-foreground-light">
          {pattern.complexity}
        </span>
      </div>

      {/* Pattern Switcher Tabs */}
      <div className="border-b border-border-muted bg-surface-75/60 px-3.5 py-2">
        <LandingSegmentedTabs
          ariaLabel="Interview pattern workbench"
          items={PATTERN_TABS}
          value={patternId}
          onChange={selectPattern}
          className="w-full justify-start overflow-x-auto"
        />
      </div>

      {/* Workbench Body */}
      <div className="space-y-3 p-3.5 sm:p-4">
        {/* 3-Mode Loop Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex max-w-full flex-wrap rounded-md border border-border-default bg-surface-75 p-0.5"
            role="group"
            aria-label="Memory loop stage"
          >
            <button
              type="button"
              aria-pressed={mode === 'room'}
              onClick={() => setMode('room')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'room'
                  ? 'bg-surface-100 font-semibold text-foreground shadow-2xs'
                  : 'text-foreground-light hover:text-foreground',
              )}
            >
              <Brain className="size-3.5 text-accent" aria-hidden="true" />
              <span>1. Memory Room</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'trace'}
              onClick={() => setMode('trace')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'trace'
                  ? 'bg-surface-100 font-semibold text-foreground shadow-2xs'
                  : 'text-foreground-light hover:text-foreground',
              )}
            >
              <Clapperboard className="size-3.5 text-accent" aria-hidden="true" />
              <span>2. Step Trace</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'recall'}
              onClick={() => setMode('recall')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'recall'
                  ? 'bg-surface-100 font-semibold text-foreground shadow-2xs'
                  : 'text-foreground-light hover:text-foreground',
              )}
            >
              <Code2 className="size-3.5 text-accent" aria-hidden="true" />
              <span>3. Recall check</span>
            </button>
          </div>

          <span className="font-mono text-[11px] text-foreground-lighter">{pattern.roomName}</span>
        </div>

        {/* Mode 1: Visual Paradox & Memory Room */}
        {mode === 'room' && (
          <div className="space-y-2.5">
            <div className="relative aspect-[16/9] overflow-hidden rounded-lg border border-border-default bg-surface-75">
              <img
                src={pattern.image}
                alt={pattern.imageAlt}
                width={720}
                height={405}
                decoding="async"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-2 bottom-2 rounded-md border border-border-default bg-studio/92 px-2.5 py-1.5 backdrop-blur-xs">
                <p className="text-[11px] font-medium text-foreground-light">
                  <strong className="font-semibold text-foreground">Paradox:</strong>{' '}
                  {pattern.paradox}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-border-brand/50 bg-surface-75 px-3 py-2 text-xs leading-relaxed text-foreground">
              <strong className="font-semibold text-accent">Invariant Rule:</strong>{' '}
              {pattern.invariant}
            </div>
          </div>
        )}

        {/* Mode 2: Live Frame-by-Frame State Trace */}
        {mode === 'trace' && (
          <div className="space-y-2.5 rounded-lg border border-border-default bg-surface-75 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-foreground">{frame.label}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFrameIdx((prev) => (prev + 1) % pattern.frames.length)}
                  className="lb-btn lb-btn--primary lb-btn--sm"
                >
                  <Play className="size-3" aria-hidden="true" />
                  <span>Step frame</span>
                </button>
                <button
                  type="button"
                  aria-label="Reset trace"
                  onClick={() => setFrameIdx(0)}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 py-1">
              {frame.cells.map((cell, idx) => {
                const active = frame.activeIndices.includes(idx);
                return (
                  <div
                    key={`${pattern.id}-${idx}`}
                    className={cn(
                      'flex flex-col items-center justify-center rounded-md border py-2.5 font-mono transition-colors',
                      active
                        ? 'border-border-brand bg-accent/15 font-bold text-foreground'
                        : 'border-border-default bg-surface-100 text-foreground-light',
                    )}
                  >
                    <span className="text-sm">{cell}</span>
                    <span className="text-[10px] text-foreground-lighter">idx {idx}</span>
                  </div>
                );
              })}
            </div>

            <div className="rounded border border-border-default bg-surface-100 px-2.5 py-1.5 font-mono text-[11px] text-accent">
              {frame.watch}
            </div>
            <LandingFeedbackBadge tone="info">{frame.note}</LandingFeedbackBadge>
          </div>
        )}

        {/* Mode 3: Blank-Line Invariant Recall Check */}
        {mode === 'recall' && (
          <div className="space-y-2.5">
            <div className="rounded-lg border border-border-default bg-studio p-3 font-mono text-xs leading-relaxed">
              {pattern.codeBefore.map((line) => (
                <div key={line} className="text-foreground-light whitespace-pre-wrap">
                  {line}
                </div>
              ))}
              <div
                className={cn(
                  'my-1 rounded border px-2 py-1 font-semibold',
                  pickedOption?.correct
                    ? 'border-border-brand bg-accent/15 text-foreground'
                    : 'border-dashed border-border-brand bg-surface-100 text-accent',
                )}
              >
                {pickedOption
                  ? `        ${pickedOption.code}`
                  : '        # Select the invariant line below…'}
              </div>
              {pattern.codeAfter.map((line) => (
                <div key={line} className="text-foreground-light whitespace-pre-wrap">
                  {line}
                </div>
              ))}
            </div>

            <div className="grid gap-1.5">
              {pattern.options.map((opt) => {
                const selected = pickedCode === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setPickedCode(opt.code)}
                    className={cn(
                      'flex items-center justify-between rounded-md border px-3 py-2 text-start font-mono text-xs transition-colors cursor-pointer',
                      selected
                        ? opt.correct
                          ? 'border-border-brand bg-accent/12 font-semibold text-foreground'
                          : 'border-warning-500 bg-warning-500/10 text-foreground'
                        : 'border-border-default bg-surface-75 text-foreground hover:bg-surface-200',
                    )}
                  >
                    <span>{opt.code}</span>
                    <span className="font-sans text-[11px] text-foreground-lighter">
                      {selected ? (opt.correct ? 'Locked' : 'Retry') : 'Pick'}
                    </span>
                  </button>
                );
              })}
            </div>

            {pickedOption && (
              <LandingFeedbackBadge tone={pickedOption.correct ? 'success' : 'warn'}>
                {pickedOption.feedback}
              </LandingFeedbackBadge>
            )}
          </div>
        )}

        {/* Workbench Footer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-2.5 text-xs">
          <div className="flex items-center gap-3">
            {mode !== 'recall' ? (
              <button
                type="button"
                onClick={() => setMode(mode === 'room' ? 'trace' : 'recall')}
                className="font-semibold text-foreground-light hover:text-foreground cursor-pointer"
              >
                Next: {mode === 'room' ? '2. Step Trace →' : '3. Recall check →'}
              </button>
            ) : (
              <span className="text-foreground-lighter">Python · Go · Java · TypeScript</span>
            )}
          </div>
          <LandingLink
            href={studioHref}
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
          >
            <span>Open in Studio</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </LandingLink>
        </div>
      </div>
    </div>
  );
}
