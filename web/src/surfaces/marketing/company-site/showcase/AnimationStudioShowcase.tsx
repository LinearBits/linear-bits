import { useEffect, useState } from 'react';
import {
  ArrowRightIcon,
  ClapperboardIcon,
  Code2Icon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  StepForwardIcon,
} from 'lucide-react';
import { ArrayBars, GraphBoard, TreeBoard } from '@linear-anim/runtime/board';
import { cn } from '@/lib/utils/cn';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSectionHeader,
} from '@/shell/landing/LandingPrimitives';
import { useRevealOnScroll, useSpotlightGlow, useTiltPlate } from './useStudioMotion';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

type AnimKind = 'graph' | 'sort' | 'heap';

const GRAPH_ADJ: number[][] = [[1, 2], [2, 3], [3], []];
const GRAPH_POS: [number, number][] = [
  [54, 96],
  [168, 42],
  [168, 150],
  [292, 96],
];
const GRAPH_STEPS = [
  {
    label: 'Relax start node S (dist = 0)',
    teams: ['team-1', 'team-0', 'team-0', 'team-0'],
    dist: ['0', '∞', '∞', '∞'],
    activeNode: 0,
    highlightEdge: [0, 1] as [number, number],
    highlightEdges: [] as [number, number][],
    note: 'Pop S (0) from min-heap → push neighbor A at dist 2 and B at dist 5.',
    codeLine: 2,
  },
  {
    label: 'Pop A (dist = 2) → shorter route to B!',
    teams: ['team-2', 'team-1', 'team-3', 'team-0'],
    dist: ['0', '2', '4', '9'],
    activeNode: 1,
    highlightEdge: [1, 2] as [number, number],
    highlightEdges: [[0, 1]] as [number, number][],
    note: 'Edge A→B relaxes B from 5 down to 2 + 2 = 4. Update priority queue!',
    codeLine: 4,
  },
  {
    label: 'Settle target T (shortest path = 7)',
    teams: ['team-2', 'team-2', 'team-2', 'team-2'],
    dist: ['0', '2', '4', '7'],
    activeNode: 3,
    highlightEdge: [2, 3] as [number, number],
    highlightEdges: [
      [0, 1],
      [1, 2],
      [2, 3],
    ] as [number, number][],
    note: 'Shortest path S → A → B → T locked at cost 7 in O((V + E) log V).',
    codeLine: 5,
  },
] as const;

const SORT_STEPS = [
  {
    label: 'Pivot 54 · Compare pointers',
    values: [72, 28, 86, 40, 54],
    tones: ['compare', 'idle', 'idle', 'idle', 'pivot'] as const,
    note: 'Compare 72 > pivot (54); hold write barrier at index 0.',
    codeLine: 2,
  },
  {
    label: 'Swap 28 & 40 below pivot',
    values: [28, 40, 86, 72, 54],
    tones: ['sorted', 'sorted', 'swap', 'idle', 'pivot'] as const,
    note: 'Partition moves smaller bars strictly left of the write cursor.',
    codeLine: 4,
  },
  {
    label: 'Drop pivot into final home index 2',
    values: [28, 40, 54, 72, 86],
    tones: ['sorted', 'sorted', 'sorted', 'idle', 'idle'] as const,
    note: 'Pivot 54 rests permanently at its sorted slot—recurse left & right.',
    codeLine: 5,
  },
] as const;

const HEAP_STEPS = [
  {
    label: 'Push 2 at leaf index 6',
    tree: [5, 12, 8, 24, 19, 14, 2],
    teams: ['team-0', 'team-0', 'team-0', 'team-0', 'team-0', 'team-0', 'team-1'],
    activeNode: 6,
    highlightChild: 6,
    note: '2 < parent 8 → violate min-heap invariant; sift up!',
    codeLine: 2,
  },
  {
    label: 'Swap 2 ↔ 8 toward root',
    tree: [5, 12, 2, 24, 19, 14, 8],
    teams: ['team-0', 'team-0', 'team-1', 'team-0', 'team-0', 'team-0', 'team-3'],
    activeNode: 2,
    highlightChild: 2,
    note: '2 < root 5 → continue climbing to index 0.',
    codeLine: 4,
  },
  {
    label: 'Min 2 crowned at root index 0',
    tree: [2, 12, 5, 24, 19, 14, 8],
    teams: ['team-2', 'team-0', 'team-2', 'team-0', 'team-0', 'team-0', 'team-0'],
    activeNode: 0,
    highlightChild: null,
    note: 'Heap invariant restored across every parent-child pair in O(log n).',
    codeLine: 5,
  },
] as const;

const CODE_SNIPPETS: Readonly<Record<AnimKind, readonly string[]>> = {
  graph: [
    'while pq:',
    '    d, u = heappop(pq)',
    '    if d > dist[u]: continue',
    '    for v, w in adj[u]:',
    '        if d + w < dist[v]:',
    '            dist[v] = d + w',
    '            heappush(pq, (dist[v], v))',
  ],
  sort: [
    'def partition(a, lo, hi):',
    '    pivot, store = a[hi], lo',
    '    for i in range(lo, hi):',
    '        if a[i] <= pivot:',
    '            a[store], a[i] = a[i], a[store]; store += 1',
    '    a[store], a[hi] = a[hi], a[store]; return store',
  ],
  heap: [
    'def sift_up(h, i):',
    '    while i > 0:',
    '        p = (i - 1) // 2',
    '        if h[i] >= h[p]: break',
    '        h[i], h[p] = h[p], h[i]',
    '        i = p',
  ],
};

const DIORAMA_PLATES: readonly {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  readonly alt: string;
  readonly note: string;
}[] = [
  {
    id: 'relax',
    label: 'Relaxation',
    src: '/assets/memory-language/guide/bellman-ford-v1.webp',
    alt: 'Weighted graph relaxation corkboard with brass pins and glowing shorter path',
    note: 'A shorter route lights up the moment edge relaxation beats the old estimate.',
  },
  {
    id: 'astar',
    label: 'A* Beacon',
    src: '/assets/memory-language/guide/a-star-v1.webp',
    alt: 'A-star wooden maze diorama with turquoise visited path and gold goal beacon',
    note: 'Exact distance traveled plus a compass beacon steers straight toward the target.',
  },
  {
    id: 'bridges',
    label: 'Bridges',
    src: '/assets/memory-language/guide/graph-bridge-v1.webp',
    alt: 'Corkboard graph bridge miniature where one red string connects two triangles',
    note: 'Remove the single red thread and the graph splits cleanly into two islands.',
  },
];

const ALGO_META: Readonly<Record<AnimKind, { time: string; space: string; keyState: string }>> = {
  graph: { time: 'O((V + E) log V)', space: 'O(V)', keyState: 'min-heap frontier' },
  sort: { time: 'O(n) partition', space: 'O(1) in-place', keyState: 'write barrier lo' },
  heap: { time: 'O(log n)', space: 'O(1) in-place', keyState: 'parent = (i − 1) // 2' },
};

export function AnimationStudioShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const [kind, setKind] = useState<AnimKind>('graph');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [plateIdx, setPlateIdx] = useState(0);
  const sectionReveal = useRevealOnScroll<HTMLElement>(0.08);
  const boardSpot = useSpotlightGlow();
  const plateSpot = useSpotlightGlow();
  const plateTilt = useTiltPlate<HTMLDivElement>(2.6);

  useEffect(() => {
    if (!playing || readReducedMotion()) return;
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 3);
    }, 2400);
    return () => window.clearInterval(id);
  }, [playing]);

  const stepIndex = step % 3;
  const activeCode = CODE_SNIPPETS[kind];
  const activeMeta = ALGO_META[kind];
  const activePlate = DIORAMA_PLATES[plateIdx] ?? DIORAMA_PLATES[0]!;
  const currentNote =
    kind === 'graph'
      ? GRAPH_STEPS[stepIndex]!.note
      : kind === 'sort'
        ? SORT_STEPS[stepIndex]!.note
        : HEAP_STEPS[stepIndex]!.note;
  const activeLine =
    kind === 'graph'
      ? GRAPH_STEPS[stepIndex]!.codeLine
      : kind === 'sort'
        ? SORT_STEPS[stepIndex]!.codeLine
        : HEAP_STEPS[stepIndex]!.codeLine;
  const currentTitle =
    kind === 'graph'
      ? GRAPH_STEPS[stepIndex]!.label
      : kind === 'sort'
        ? SORT_STEPS[stepIndex]!.label
        : HEAP_STEPS[stepIndex]!.label;

  return (
    <section
      ref={sectionReveal.ref}
      id="animations"
      data-revealed={sectionReveal.revealed ? 'true' : 'false'}
      className="lb-band lb-band--surface lb-reveal-block"
      aria-labelledby="animations-showcase-title"
    >
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="animations-showcase-title"
          eyebrow="Animation Hub & Code Studio"
          title="Scrub every pointer, wave, and swap—line for line with code"
          subtitle="Pause, step backward, and inspect real data structures powered by our visualization runtime, alongside motion Memory Rooms and a multi-language Code Studio."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <LandingLink href={viewer.animationHref} className="lb-btn lb-btn--ghost lb-btn--sm">
                <ClapperboardIcon className="size-3.5" aria-hidden="true" />
                <span>Open Animation Hub</span>
              </LandingLink>
              <LandingLink href="/learn/studio" className="lb-btn lb-btn--primary lb-btn--sm">
                <Code2Icon className="size-3.5" aria-hidden="true" />
                <span>Launch Code Studio</span>
              </LandingLink>
            </div>
          }
        />

        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Live Interactive Board + Synced Code */}
          <div
            className="lb-card lb-spotlight-card flex flex-col justify-between gap-3.5 p-4 sm:p-5"
            onPointerMove={boardSpot.onPointerMove}
            onPointerLeave={boardSpot.onPointerLeave}
          >
            <span ref={boardSpot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
            <div className="relative z-[1] flex flex-1 flex-col space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-muted pb-3">
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Algorithm visualizers"
                >
                  {(
                    [
                      { id: 'graph', label: 'Dijkstra Graph' },
                      { id: 'sort', label: 'QuickSort Bars' },
                      { id: 'heap', label: 'Min-Heap Sift' },
                    ] as const
                  ).map((item) => (
                    <button
                      tabIndex={0}
                      key={item.id}
                      type="button"
                      aria-pressed={kind === item.id}
                      onClick={() => {
                        setKind(item.id);
                        setStep(0);
                      }}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                        kind === item.id
                          ? 'border-border-brand bg-accent/14 font-semibold text-foreground'
                          : 'border-border-default bg-surface-75 text-foreground-light hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={playing}
                    onClick={() => setPlaying((was) => !was)}
                    className="lb-btn lb-btn--subtle lb-btn--sm"
                  >
                    {playing ? (
                      <>
                        <PauseIcon className="size-3" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <PlayIcon className="size-3" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setStep((prev) => (prev + 1) % 3);
                    }}
                    className="lb-btn lb-btn--primary lb-btn--sm"
                  >
                    <StepForwardIcon className="size-3" aria-hidden="true" />
                    <span>Step {stepIndex + 1}/3</span>
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label="Reset visualizer"
                    onClick={() => {
                      setPlaying(false);
                      setStep(0);
                    }}
                    className="lb-btn lb-btn--ghost lb-btn--sm"
                  >
                    <RotateCcwIcon className="size-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid flex-1 gap-3 md:grid-cols-[0.98fr_1.02fr] md:items-center">
                <div className="lb-viz-frame flex flex-col justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-foreground">
                    {currentTitle}
                  </span>

                  {kind === 'graph' && (
                    <GraphBoard
                      adj={GRAPH_ADJ}
                      pos={GRAPH_POS}
                      nodeClass={(n) => GRAPH_STEPS[stepIndex]!.teams[n] ?? 'team-0'}
                      label={(n) => ['S', 'A', 'B', 'T'][n] ?? n}
                      nodeBadge={(n) => GRAPH_STEPS[stepIndex]!.dist[n]}
                      edgeLabel={(v, u) =>
                        v === 0 && u === 1
                          ? 2
                          : v === 0 && u === 2
                            ? 5
                            : v === 1 && u === 2
                              ? 2
                              : v === 1 && u === 3
                                ? 7
                                : 3
                      }
                      directed
                      activeNode={GRAPH_STEPS[stepIndex]!.activeNode}
                      highlightEdge={GRAPH_STEPS[stepIndex]!.highlightEdge}
                      highlightEdges={[...GRAPH_STEPS[stepIndex]!.highlightEdges]}
                      edgeTone="good"
                      width={340}
                      height={190}
                      style={{ width: '100%', height: 'auto', maxHeight: '15.25rem' }}
                    />
                  )}

                  {kind === 'sort' && (
                    <ArrayBars
                      values={[...SORT_STEPS[stepIndex]!.values]}
                      tone={(i) => SORT_STEPS[stepIndex]!.tones[i] ?? 'idle'}
                      height={175}
                      max={95}
                    />
                  )}

                  {kind === 'heap' && (
                    <TreeBoard
                      tree={[...HEAP_STEPS[stepIndex]!.tree]}
                      nodeClass={(i) => HEAP_STEPS[stepIndex]!.teams[i] ?? 'team-0'}
                      activeNode={HEAP_STEPS[stepIndex]!.activeNode}
                      highlightChild={HEAP_STEPS[stepIndex]!.highlightChild}
                      nodeRadius={15}
                      gapX={46}
                      gapY={44}
                      style={{ width: '100%', height: 'auto', maxHeight: '13rem' }}
                    />
                  )}
                </div>

                <div className="space-y-2.5 min-w-0">
                  <div className="lb-code-panel py-2">
                    {activeCode.map((line, idx) => (
                      <div
                        key={`${kind}-${idx}`}
                        className={cn('lb-code-line', idx === activeLine && 'is-active')}
                      >
                        <span className="lb-code-line__num">{idx + 1}</span>
                        <code>
                          <HighlightedCodeLine code={line} lang="python" />
                        </code>
                      </div>
                    ))}
                  </div>
                  <LandingFeedbackBadge tone="info">{currentNote}</LandingFeedbackBadge>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 font-mono text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span className="lb-tint-pill lb-tint-pill--emerald">Time: {activeMeta.time}</span>
                <span className="lb-tint-pill lb-tint-pill--sky">Space: {activeMeta.space}</span>
              </div>
              <span className="lb-tint-pill lb-tint-pill--violet">{activeMeta.keyState}</span>
            </div>
          </div>

          {/* Right: Clean Handcrafted Diorama Plates + Multi-Language Runner Highlights */}
          <div
            className="lb-card lb-spotlight-card flex flex-col justify-between gap-4 p-4 sm:p-5"
            onPointerMove={plateSpot.onPointerMove}
            onPointerLeave={plateSpot.onPointerLeave}
          >
            <span ref={plateSpot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
            <div className="relative z-[1] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Handcrafted Graph Plates
                </span>
                <div
                  className="inline-flex gap-1"
                  role="group"
                  aria-label="Graph field guide plates"
                >
                  {DIORAMA_PLATES.map((plate, idx) => (
                    <button
                      tabIndex={0}
                      key={plate.id}
                      type="button"
                      aria-pressed={idx === plateIdx}
                      onClick={() => setPlateIdx(idx)}
                      className={cn(
                        'rounded border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                        idx === plateIdx
                          ? 'border-border-brand bg-accent/15 text-foreground font-semibold'
                          : 'border-transparent text-foreground-light hover:text-foreground',
                      )}
                    >
                      {plate.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                ref={plateTilt.ref}
                onPointerMove={plateTilt.onPointerMove}
                onPointerLeave={plateTilt.onPointerLeave}
                className="lb-diorama-plate lb-tilt-plate"
              >
                <div
                  key={activePlate.id}
                  className="lb-panel-fade relative aspect-[16/10] bg-surface-200"
                >
                  <img
                    src={activePlate.src}
                    alt={activePlate.alt}
                    width={640}
                    height={400}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="lb-diorama-plate__caption">
                  <p className="lb-hand-note text-xs text-accent text-pretty">
                    “{activePlate.note}”
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <p className="font-semibold text-foreground">4 Languages</p>
                  <p className="mt-0.5 text-[11px] text-foreground-light">
                    Python · Go · Java · TypeScript with unified test harnesses.
                  </p>
                </div>
                <div className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <p className="font-semibold text-foreground">AI Coach + Echoes</p>
                  <p className="mt-0.5 text-[11px] text-foreground-light">
                    Targeted constraint hints without spoiling your recall loop.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href="/learn/studio?item=prep-arrays-two-sum&mode=visualize&focus=problem"
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Step Two Sum live in Studio</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              <LandingLink
                href="/learn/map/algorithms"
                className="font-medium text-foreground-light hover:text-foreground"
              >
                Browse algorithms →
              </LandingLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
