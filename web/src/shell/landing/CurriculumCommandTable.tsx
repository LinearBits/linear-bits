import { Fragment, useMemo, useState } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  ChevronDownIcon,
  Code2Icon,
  CpuIcon,
  LayersIcon,
  NetworkIcon,
  SearchIcon,
  SigmaIcon,
  TerminalIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { LandingLink, LandingSectionHeader } from './LandingPrimitives';

type RoundFilter = 'all' | 'coding' | 'systems' | 'languages' | 'math';
type TargetLevel = 'all' | 'swe' | 'senior' | 'staff';

interface CurriculumTrackRow {
  readonly id: string;
  readonly title: string;
  readonly code: string;
  readonly round: Exclude<RoundFilter, 'all'>;
  readonly roundLabel: string;
  readonly targets: readonly Exclude<TargetLevel, 'all'>[];
  readonly targetLabel: string;
  readonly icon: typeof BookOpenIcon;
  readonly href: string;
  readonly summary: string;
  readonly chapters: readonly string[];
  readonly formatTools: readonly string[];
}

const CURRICULUM_TRACKS: readonly CurriculumTrackRow[] = [
  {
    id: 'algorithms',
    title: 'Algorithms',
    code: 'CS-ALG',
    round: 'coding',
    roundLabel: 'Coding Rounds',
    targets: ['swe', 'senior', 'staff'],
    targetLabel: 'SWE · Senior · Staff',
    icon: Code2Icon,
    href: '/learn/map/algorithms',
    summary:
      'Search, windowing, graphs, dynamic programming, backtracking, greedy commitments, and complexity budgets.',
    chapters: [
      'Binary Search & Answer Space',
      'Sliding Window & Prefix Sum',
      'Graphs (BFS, DFS, Topo, Dijkstra)',
      'Dynamic Programming & Tables',
      'Backtracking & Pruning',
      'Greedy, Intervals & Sorting',
      'Two-Pointer Memory Class',
    ],
    formatTools: ['Memory Rooms', 'Step Animations', 'Runtime Simulator', 'Code Studio'],
  },
  {
    id: 'data-structures',
    title: 'Data Structures',
    code: 'CS-DS',
    round: 'coding',
    roundLabel: 'Coding Rounds',
    targets: ['swe', 'senior'],
    targetLabel: 'SWE · Senior',
    icon: LayersIcon,
    href: '/learn/map/data-structures',
    summary:
      'Pointer invariants, hash lookups, monotonic deques, recursive trees, prefix tries, heaps, grids, and relational SQL.',
    chapters: [
      'Arrays & Two Pointers',
      'Strings & Parsing',
      'Hash Maps & Frequency Tables',
      'Linked Lists & Fast/Slow Pointers',
      'Stacks & Monotonic Queues',
      'Trees, BSTs, Tries & Heaps',
      'Matrices & SQL Queries',
    ],
    formatTools: ['Memory Cards', 'Visual Pointers', 'Graded Checkpoints', 'Code Studio'],
  },
  {
    id: 'design',
    title: 'System Design',
    code: 'SYS-ARC',
    round: 'systems',
    roundLabel: 'Systems & Incidents',
    targets: ['senior', 'staff'],
    targetLabel: 'Senior · Staff',
    icon: NetworkIcon,
    href: '/learn/map/design',
    summary:
      'Distributed storage, caching, sharding, rate limiting, queues, object-oriented APIs, and production trade-off blueprints.',
    chapters: [
      'Capacity, Latency & Back-of-Envelope',
      'Caching, Sharding & Consistent Hashing',
      'Queues, Streams & Idempotency',
      'Rate Limiters, Feeds & Search Systems',
      'Object-Oriented Data Structure APIs',
      'System Design Problem Atlas',
    ],
    formatTools: ['Architecture Atlas', 'Trade-Off Wizards', 'Case Studies', 'Checkpoints'],
  },
  {
    id: 'tech-prep',
    title: 'Full-Stack Tech Prep',
    code: 'SYS-OPS',
    round: 'systems',
    roundLabel: 'Systems & Incidents',
    targets: ['swe', 'senior', 'staff'],
    targetLabel: 'SWE · Senior · Staff',
    icon: CpuIcon,
    href: '/learn/tech',
    summary:
      'Backend, frontend, database, cloud, and concurrency interview drills with timed rubrics and live incident triage.',
    chapters: [
      'Concise 30s TL;DR vs Deep-Dive Theory Q&A',
      'Production Incident Triage Scenarios',
      'Timed Senior/Staff Rubric Drills',
      'Keyboard-First MCQs & Flashcard Deck',
      'Runnable Scratch Snippets & Failure Modes',
    ],
    formatTools: ['Incident Triage', 'Timed Rubrics', 'Flashcards', 'Scratch Runner'],
  },
  {
    id: 'python-micro',
    title: 'Python (Micro)',
    code: 'LNG-PY',
    round: 'languages',
    roundLabel: 'Language Fluency',
    targets: ['swe', 'senior'],
    targetLabel: 'SWE · Senior',
    icon: TerminalIcon,
    href: '/learn/map/python-micro-coding',
    summary:
      'Composable Python code shapes so interview syntax never slows down your algorithmic reasoning.',
    chapters: [
      'Lists, Grids & Prefix Accumulation',
      'Dicts, Sets & Counter Idioms',
      'Deque Frontiers, Bisect & Heapq Tuples',
      'Closures, Recursion & @cache Memoization',
      'Bare Nodes, Dataclasses & Iterators',
      'Asyncio, Generics & Typing',
    ],
    formatTools: ['Predict-Output Labs', 'Micro Drills', 'Bug Clinic', 'Runnable Python'],
  },
  {
    id: 'go-micro',
    title: 'Go (Micro)',
    code: 'LNG-GO',
    round: 'languages',
    roundLabel: 'Language Fluency',
    targets: ['swe', 'senior', 'staff'],
    targetLabel: 'SWE · Senior · Staff',
    icon: TerminalIcon,
    href: '/learn/map/golang-tiny',
    summary:
      'Idiomatic Go interview shapes from slice backing arrays and pointer structs to channels and cancellation.',
    chapters: [
      'Values, Slices & Backing-Array Traps',
      'Maps, Sets & Two-Pointer Control Flow',
      'Pointer Structs, Trees & Custom Heaps',
      'Union-Find, BFS/DFS & DP Tables in Go',
      'Goroutines, Channels, Select & Context',
      'Table-Driven Verification',
    ],
    formatTools: ['Predict-Output Labs', 'Pointer Traces', 'Concurrency Drills', 'Runnable Go'],
  },
  {
    id: 'java-micro',
    title: 'Java (Micro)',
    code: 'LNG-JV',
    round: 'languages',
    roundLabel: 'Language Fluency',
    targets: ['swe', 'senior'],
    targetLabel: 'SWE · Senior',
    icon: TerminalIcon,
    href: '/learn/map/java-micro-coding',
    summary:
      'Clean Java collection idioms, overflow-safe comparators, object references, generics, and concurrency.',
    chapters: [
      'Primitives, Wrappers & Reference Identity',
      'Arrays, Lists, Maps & Nested Collections',
      'ArrayDeque Stacks/Queues & PriorityQueue',
      'Overflow-Safe Comparators & Binary Search',
      'Graphs, Rolling DP & Backtracking Snapshots',
      'Streams, Generics & ExecutorService',
    ],
    formatTools: ['Predict-Output Labs', 'Collection Idioms', 'Refactor Drills', 'Runnable Java'],
  },
  {
    id: 'calculus-math',
    title: 'Calculus & Discrete Math',
    code: 'MTH-CAL',
    round: 'math',
    roundLabel: 'Math & Foundations',
    targets: ['swe', 'senior'],
    targetLabel: 'SWE · ML · Systems',
    icon: SigmaIcon,
    href: '/learn/map/ext-math-calculus',
    summary:
      'Visual simulators and Python labs for rates of change, optimization, series bounds, counting, and probability.',
    chapters: [
      'Limits, Continuity & Secant-to-Tangent',
      'Differential Calculus & Optimization',
      'Integral Accumulation & Riemann Sums',
      'Infinite Series, Taylor Bounds & Newton Method',
      'Sets, Combinatorics, Expectation & Modular Math',
    ],
    formatTools: ['Interactive Simulators', 'KaTeX + Python Labs', 'Flashcards', 'Mock Exams'],
  },
];

const ROUND_FILTERS: readonly { id: RoundFilter; label: string }[] = [
  { id: 'all', label: 'All Courses & Tracks' },
  { id: 'coding', label: 'Coding Rounds' },
  { id: 'systems', label: 'Systems & Incidents' },
  { id: 'languages', label: 'Language Fluency' },
  { id: 'math', label: 'Math & Foundations' },
];

const ROUND_TINT_CLASS: Readonly<Record<Exclude<RoundFilter, 'all'>, string>> = {
  coding: 'lb-tint-pill--emerald',
  systems: 'lb-tint-pill--sky',
  languages: 'lb-tint-pill--violet',
  math: 'lb-tint-pill--amber',
};

const LEVEL_FILTERS: readonly { id: TargetLevel; label: string }[] = [
  { id: 'all', label: 'All Bars' },
  { id: 'swe', label: 'SWE' },
  { id: 'senior', label: 'Senior' },
  { id: 'staff', label: 'Staff' },
];

export function CurriculumCommandTable({ canOpenTech = true }: { readonly canOpenTech?: boolean }) {
  const { problemCount } = useSiteStats();
  const [round, setRound] = useState<RoundFilter>('all');
  const [level, setLevel] = useState<TargetLevel>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>('algorithms');

  const tracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURRICULUM_TRACKS.filter((row) => {
      if (round !== 'all' && row.round !== round) return false;
      if (level !== 'all' && !row.targets.includes(level)) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.summary.toLowerCase().includes(q) ||
        row.roundLabel.toLowerCase().includes(q) ||
        row.chapters.some((ch) => ch.toLowerCase().includes(q))
      );
    });
  }, [level, query, round]);

  return (
    <section
      id="curriculum"
      className="lb-band lb-band--surface"
      aria-labelledby="curriculum-title"
    >
      <div className="lb-landing__container space-y-4">
        <LandingSectionHeader
          titleId="curriculum-title"
          eyebrow="Complete technical interview curriculum"
          title="Every course and round in one Studio syllabus"
          subtitle={`Filter across Algorithms, Data Structures, System Design, Python, Go, Java, Calculus & Discrete Math, and Full-Stack Tech Prep${problemCount > 0 ? ` — backed by ${countLabel(problemCount, 'problem')} with runnable verification.` : '.'}`}
          action={
            <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost lb-btn--sm">
              <span>Open full Course Map</span>
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          }
        />

        {/* Compact Studio Filter Bar */}
        <div className="lb-card flex flex-col gap-2.5 p-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by interview round"
          >
            {ROUND_FILTERS.map((item) => {
              const active = round === item.id;
              return (
                <button
                  tabIndex={0}
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRound(item.id)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-border-brand bg-surface-200 font-semibold text-foreground'
                      : 'border-transparent bg-transparent text-foreground-light hover:bg-surface-75 hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-md border border-border-muted bg-surface-75 p-0.5"
              role="group"
              aria-label="Filter by target seniority"
            >
              {LEVEL_FILTERS.map((item) => {
                const active = level === item.id;
                return (
                  <button
                    tabIndex={0}
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLevel(item.id)}
                    className={cn(
                      'rounded px-2 py-0.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-surface-100 font-semibold text-foreground shadow-2xs'
                        : 'text-foreground-light hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <label className="relative flex min-w-[13rem] flex-1 items-center sm:flex-initial">
              <SearchIcon
                className="pointer-events-none absolute start-2.5 size-3.5 text-foreground-lighter"
                aria-hidden="true"
              />
              <input
                id="curriculum-filter-search"
                name="curriculumQuery"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter chapters or topics…"
                aria-label="Filter courses, chapters, or interview topics"
                className="h-7 w-full rounded-md border border-border-default bg-surface-75 ps-8 pe-2.5 text-xs text-foreground placeholder:text-foreground-lighter focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
          </div>
        </div>

        {/* Semantic Responsive Studio Data Table */}
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="curriculum-title"
          className="lb-deck-table-wrap"
        >
          <table className="lb-deck-table">
            <thead>
              <tr>
                <th scope="col">Course / Track</th>
                <th scope="col">Interview Round</th>
                <th scope="col">Target Bar</th>
                <th scope="col">Core Invariants &amp; Scope</th>
                <th scope="col" className="text-end pe-5">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {tracks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-xs text-foreground-light">
                    No curriculum tracks match &ldquo;{query}&rdquo;.{' '}
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => {
                        setRound('all');
                        setLevel('all');
                        setQuery('');
                      }}
                      className="font-semibold text-accent underline cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              ) : (
                tracks.map((row) => {
                  const Icon = row.icon;
                  const expanded = expandedId === row.id;
                  const rowHref =
                    row.id === 'tech-prep' && !canOpenTech ? '/learn/map/design' : row.href;
                  return (
                    <Fragment key={row.id}>
                      <tr className="lb-deck-row">
                        <th scope="row" className="text-start font-semibold text-foreground">
                          <div className="flex items-center gap-2.5 text-start">
                            <button
                              tabIndex={0}
                              type="button"
                              aria-expanded={expanded}
                              aria-label={`${expanded ? 'Collapse' : 'Preview'} ${row.title} syllabus`}
                              onClick={() => setExpandedId(expanded ? null : row.id)}
                              className="grid size-6 shrink-0 place-items-center rounded border border-border-default bg-surface-75 text-foreground-light hover:text-foreground cursor-pointer"
                            >
                              <ChevronDownIcon
                                className={cn(
                                  'size-3.5 transition-transform',
                                  expanded && 'rotate-180 text-accent',
                                )}
                                aria-hidden="true"
                              />
                            </button>
                            <span
                              className={cn(
                                'grid size-7 shrink-0 place-items-center rounded-md border',
                                ROUND_TINT_CLASS[row.round],
                              )}
                            >
                              <Icon className="size-3.5" aria-hidden="true" />
                            </span>
                            <div>
                              <span className="block text-sm font-semibold text-foreground">
                                {row.title}
                              </span>
                              <span className="font-mono text-xs text-foreground-lighter">
                                {row.code}
                              </span>
                            </div>
                          </div>
                        </th>
                        <td data-col-label="Round" className="whitespace-nowrap">
                          <span className={cn('lb-tint-pill', ROUND_TINT_CLASS[row.round])}>
                            {row.roundLabel}
                          </span>
                        </td>
                        <td
                          data-col-label="Target"
                          className="whitespace-nowrap font-mono text-xs text-foreground-light"
                        >
                          {row.targetLabel}
                        </td>
                        <td
                          data-col-label="Scope"
                          className="max-w-md text-xs leading-relaxed text-foreground-light"
                        >
                          {row.summary}
                        </td>
                        <td className="whitespace-nowrap text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              tabIndex={0}
                              type="button"
                              aria-expanded={expanded}
                              onClick={() => setExpandedId(expanded ? null : row.id)}
                              className="lb-btn lb-btn--subtle lb-btn--sm text-xs"
                            >
                              {expanded ? 'Hide syllabus' : 'Syllabus'}
                            </button>
                            <LandingLink href={rowHref} className="lb-btn lb-btn--ghost lb-btn--sm">
                              <span>Open</span>
                              <ArrowRightIcon className="size-3" aria-hidden="true" />
                            </LandingLink>
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="lb-deck-detail">
                          <td colSpan={5}>
                            <div className="lb-syllabus-reveal flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                              <div className="space-y-1.5">
                                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground-lighter">
                                  Syllabus modules &amp; interview patterns
                                </p>
                                <ul
                                  className="flex flex-wrap gap-1.5"
                                  aria-label={`${row.title} syllabus modules`}
                                >
                                  {row.chapters.map((chapter) => (
                                    <li
                                      key={chapter}
                                      className="rounded border border-border-default bg-surface-100 px-2 py-1 text-xs text-foreground"
                                    >
                                      {chapter}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {row.formatTools.map((tool) => (
                                  <span
                                    key={tool}
                                    className="rounded-full border border-border-brand/50 bg-surface-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-accent"
                                  >
                                    {tool}
                                  </span>
                                ))}
                                <LandingLink
                                  href={rowHref}
                                  className="lb-btn lb-btn--primary lb-btn--sm ms-1"
                                >
                                  <span>Start {row.title}</span>
                                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                                </LandingLink>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
