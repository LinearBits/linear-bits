import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface RaceInput {
  target: number;
}

/** A search node: the car's (position, speed) and the instructions that first reached it. */
interface Pair {
  pos: number;
  speed: number;
  path: string;
}

interface RaceState {
  target: number;
  levels: Pair[][]; // levels[d] = pairs first reached with d instructions
  level: number | null; // level whose pairs were just generated
  seen: number; // pairs stamped as seen so far
  answer: number | null;
  answerPath: string | null;
  done: boolean;
}

const pairText = (p: { pos: number; speed: number }) => `(${p.pos}, ${p.speed})`;
const listText = (items: string[]) => (items.length ? items.join(', ') : 'none');

function record({ target }: RaceInput): Frame<RaceState>[] {
  const levels: Pair[][] = [[{ pos: 0, speed: 1, path: '' }]];
  const seen = new Set<string>(['0,1']);
  const { emit, frames } = createRecorder<RaceState>(() => ({
    target,
    levels: levels.map((row) => row.slice()),
    level: null,
    seen: seen.size,
    answer: null,
    answerPath: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Start at 0 with speed +1. A: position += speed, speed doubles. R: speed becomes −1 (or +1). Only (position, speed) matters, so BFS over pairs toward ${target}: level d = pairs first reached in d instructions. Level 0: (0, 1).`,
    { level: 0 },
  );

  let answer: number | null = null;
  let answerPath: string | null = null;
  for (let d = 1; answer === null && levels[d - 1]!.length > 0; d++) {
    const next: Pair[] = [];
    const added: string[] = [];
    const outside: string[] = [];
    let repeats = 0;
    let hit: Pair | null = null;
    let hitFrom: Pair | null = null;
    for (const p of levels[d - 1]!) {
      const np = p.pos + p.speed;
      const ns = p.speed * 2;
      if (np === target) {
        hit = { pos: np, speed: ns, path: `${p.path}A` };
        hitFrom = p;
        break;
      }
      if (np > 0 && np < 2 * target) {
        if (seen.has(`${np},${ns}`)) repeats++;
        else {
          seen.add(`${np},${ns}`);
          next.push({ pos: np, speed: ns, path: `${p.path}A` });
          added.push(`A→${pairText({ pos: np, speed: ns })}`);
        }
      } else {
        outside.push(pairText({ pos: np, speed: ns }));
      }
      const rs = p.speed < 0 ? 1 : -1;
      if (seen.has(`${p.pos},${rs}`)) repeats++;
      else {
        seen.add(`${p.pos},${rs}`);
        next.push({ pos: p.pos, speed: rs, path: `${p.path}R` });
        added.push(`R→${pairText({ pos: p.pos, speed: rs })}`);
      }
    }
    if (hit && hitFrom) {
      levels.push([...next, hit]);
      answer = d;
      answerPath = hit.path;
      emit(
        'HIT',
        `level ${d}`,
        `Level ${d}: expanding level ${d - 1} in order, A from ${pairText(hitFrom)} lands on position ${target}, so the search stops. The string that reached it is ${hit.path}: ${d} instruction${d === 1 ? '' : 's'}.`,
        { levels: levels.map((row) => row.slice()), level: d, seen: seen.size, answer, answerPath },
      );
      break;
    }
    levels.push(next);
    const pruned = outside.length
      ? ` Outside (0, ${2 * target}), dropped: ${outside.join(', ')}.`
      : '';
    const repeated = repeats
      ? ` ${repeats} already-seen pair${repeats === 1 ? '' : 's'} skipped.`
      : '';
    emit(
      'LEVEL',
      `level ${d}: ${next.length} new`,
      `Level ${d}: A and R from each level-${d - 1} pair. New: ${listText(added)}.${pruned}${repeated} No A has landed on ${target} yet.`,
      { levels: levels.map((row) => row.slice()), level: d, seen: seen.size },
    );
  }

  emit(
    'DONE',
    answer === null ? 'unreachable' : `${answer} instructions`,
    answer === null
      ? `The frontier emptied without landing on ${target}.`
      : `Breadth-first order reaches every pair with its fewest instructions, and the first A onto ${target} came on level ${answer}, so the answer is ${answer} (${answerPath}).`,
    {
      levels: levels.map((row) => row.slice()),
      level: answer,
      seen: seen.size,
      answer,
      answerPath,
      done: true,
    },
    'good',
  );
  return frames;
}

/** The pairs the winning string passes through, as "pos,speed" keys. */
function pathKeys(path: string | null): Set<string> {
  const keys = new Set<string>();
  if (path === null) return keys;
  let pos = 0;
  let speed = 1;
  keys.add('0,1');
  for (const step of path) {
    if (step === 'A') {
      pos += speed;
      speed *= 2;
    } else {
      speed = speed < 0 ? 1 : -1;
    }
    keys.add(`${pos},${speed}`);
  }
  return keys;
}

function View({ frame }: PluginViewProps<RaceState>) {
  const s = frame.state;
  const onPath = pathKeys(s.done ? s.answerPath : null);
  const rail = (
    <>
      <RailGroup label="search">
        <RailStat k="level" v={s.level ?? '—'} tone="accent" />
        <RailStat k="frontier" v={s.level !== null ? (s.levels[s.level]?.length ?? 0) : '—'} />
        <RailStat k="seen" v={s.seen} />
      </RailGroup>
      <RailResult
        label="answer"
        value={s.answer ?? '…'}
        tone={s.answer !== null ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-2">
        {s.levels.map((row, d) => {
          const tone = (j: number) => {
            const p = row[j]!;
            if (p.pos === s.target) return 'found';
            if (onPath.has(`${p.pos},${p.speed}`) && s.answerPath?.startsWith(p.path)) {
              return 'match';
            }
            return d === s.level ? 'mid' : '';
          };
          return (
            <div key={d} className="flex items-center gap-2">
              <span
                className={cn(
                  'w-14 shrink-0',
                  vizText.xs,
                  d === s.level ? 'text-ink' : 'text-ink3',
                )}
              >
                level {d}
              </span>
              {row.length ? (
                <ArrayRow
                  values={row.map((p) => `${p.pos},${p.speed}`)}
                  cellTone={tone}
                  cellSize={46}
                  label={(j) => row[j]!.path || '—'}
                  pointerSpace={false}
                />
              ) : (
                <span className={cn('text-ink3', vizText.xs)}>(empty)</span>
              )}
            </div>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RaceState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="level" v={s.level ?? '—'} />
      <VizStatRow
        k="pairs on level"
        v={s.level !== null ? (s.levels[s.level]?.length ?? 0) : '—'}
      />
      <VizStatRow k="pairs seen" v={s.seen} />
      <VizStatRow
        k="answer"
        v={s.answer !== null ? `${s.answer} instructions (${s.answerPath})` : '…searching'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-80-race-car';
export const title = 'Race Car';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 't6', label: 'target 6', value: { target: 6 } },
    { id: 't3', label: 'target 3', value: { target: 3 } },
    {
      id: 't5',
      label: 'target 5 (turn back twice)',
      value: { target: 5 },
      hint: 'Expected 7 (AARARAA): stop at 3, reverse, back up to 2, reverse again, then AA to 5. Only ever overshooting and coming back costs 8.',
    },
  ] satisfies SampleInput<RaceInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RaceState | undefined;
    const v = s?.answer;
    return v === null || v === undefined
      ? { ok: false, label: 'unreachable' }
      : { ok: true, label: `${v} instructions` };
  },
};
