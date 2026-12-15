import {
  simulateCanonical,
  type HorizonLevel,
  type HorizonSpan,
} from '@/surfaces/learning/dojo/games/sweep-line/engine/horizon';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/** One layout per rung; MECHANICS below is written index-for-index against it. */
const LAYOUTS = ['disjoint', 'pair-overlap', 'nested', 'shared-coordinate', 'mixed'] as const;

type HorizonLayout = (typeof LAYOUTS)[number];

const TITLES = [
  'Quiet coves',
  'Two beams cross',
  'A nest of rings',
  'The shared coordinate',
  'The working coast',
];

const MECHANICS = [
  'Spans that never touch hold the count at one: the beam stops only at boundaries and skips every coordinate between them.',
  'One crossing pair lifts the running count to two, and the instant after that second start is the only place the maximum could move.',
  'Rings inside rings push the count up once per opening, so a nest records a new maximum on every start and nothing on the way back down.',
  'When one span ends exactly where the next begins, the end has to be read first — otherwise the count invents an overlap that was never there.',
  'A working coastline mixes all of it, and the one pass still reports how high the count ever got and the boundary where it first got there.',
];

/** Calibrated against the authored Horizon Sweep ladder (7, 8, 11, 12, 18). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 12 },
  { min: 6, max: 13 },
  { min: 8, max: 16 },
  { min: 9, max: 18 },
  { min: 10, max: 26 },
];

/** Spans separated by real gaps: the count rises to one and falls straight back. */
function disjointSpans(rng: ArcadeRng, count: number): HorizonSpan[] {
  const spans: HorizonSpan[] = [];
  let cursor = rng.int(0, 3);
  for (let index = 0; index < count; index += 1) {
    const end = cursor + rng.int(2, 4);
    spans.push({ start: cursor, end });
    cursor = end + rng.int(1, 3);
  }
  return spans;
}

/** One crossing pair on an otherwise quiet coast, so the peak is exactly two. */
function pairOverlapSpans(rng: ArcadeRng, count: number): HorizonSpan[] {
  const spans: HorizonSpan[] = [];
  let cursor = rng.int(0, 3);
  const crossed = rng.int(0, count - 2);
  for (let index = 0; index < count - 1; index += 1) {
    const end = cursor + rng.int(3, 5);
    spans.push({ start: cursor, end });
    cursor = end + rng.int(2, 4);
  }
  const host = spans[crossed]!;
  spans.push({ start: host.start + rng.int(1, 2), end: host.end + rng.int(1, 2) });
  return spans;
}

/** Rings inside rings: every start is later and every end is earlier. */
function nestedSpans(rng: ArcadeRng, count: number): HorizonSpan[] {
  const spans: HorizonSpan[] = [];
  let start = rng.int(0, 2);
  // Wide enough that trimming both edges `count` times still leaves a real span.
  let end = start + 4 * count + rng.int(2, 5);
  for (let index = 0; index < count; index += 1) {
    spans.push({ start, end });
    start += rng.int(1, 2);
    end -= rng.int(1, 2);
  }
  return spans;
}

/**
 * A chain of spans that hand off at a single coordinate, plus bridges straddling
 * those handoffs — the exact place a sweep that opens before it closes reads one
 * span too many.
 */
function sharedCoordinateSpans(rng: ArcadeRng, count: number): HorizonSpan[] {
  const bridges = count >= 5 ? 2 : 1;
  const links = count - bridges;
  const marks = [rng.int(0, 3)];
  for (let index = 0; index < links; index += 1) marks.push(marks[index]! + rng.int(4, 6));
  const spans: HorizonSpan[] = [];
  for (let index = 0; index < links; index += 1) {
    spans.push({ start: marks[index]!, end: marks[index + 1]! });
  }
  for (let bridge = 0; bridge < bridges; bridge += 1) {
    const seam = marks[(bridge % (links - 1)) + 1]!;
    spans.push({ start: seam - rng.int(1, 2), end: seam + rng.int(1, 2) });
  }
  return spans;
}

/** Staggered starts and uneven lengths — the shape the sweep is actually for. */
function mixedSpans(rng: ArcadeRng, count: number): HorizonSpan[] {
  const spans: HorizonSpan[] = [];
  let start = rng.int(0, 2);
  for (let index = 0; index < count; index += 1) {
    spans.push({ start, end: start + rng.int(3, 6) });
    start += rng.int(1, 3);
  }
  return spans;
}

function spansFor(layout: HorizonLayout, rng: ArcadeRng, count: number): HorizonSpan[] {
  if (layout === 'disjoint') return disjointSpans(rng, count);
  if (layout === 'pair-overlap') return pairOverlapSpans(rng, count);
  if (layout === 'nested') return nestedSpans(rng, count);
  if (layout === 'shared-coordinate') return sharedCoordinateSpans(rng, count);
  return mixedSpans(rng, count);
}

/** One sweep-line ladder — this problem's own coastline. */
export function buildHorizonArcadeLevels(spec: ProblemArcadeSpec): HorizonLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|horizon`);
  const step = difficultyStep(spec.difficulty);
  return LAYOUTS.map((layout, index) => {
    // Six spans is the ceiling: a longer coastline can push the marker walk of
    // the final rung past the action budget a level is allowed to cost.
    const count = (index >= 3 ? 4 : 3) + step;
    const mode = layout === 'mixed' ? 'first-peak' : 'peak';
    return pickArcadeLevel<HorizonLevel>(() => {
      const spans = spansFor(layout, rng, count);
      const draft: HorizonLevel = {
        id: arcadeLevelId(index),
        title: TITLES[index]!,
        objective:
          mode === 'first-peak'
            ? `Sweep ${countLabel(spans.length, 'span')}, then point at where the peak began.`
            : `Sweep ${countLabel(spans.length, 'span')} and record the peak overlap.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        spans,
        mode,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A coastline the canonical sweep cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
