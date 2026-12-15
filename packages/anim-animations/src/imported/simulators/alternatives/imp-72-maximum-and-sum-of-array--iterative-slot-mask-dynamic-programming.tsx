import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface AndInput {
  nums: number[];
  numSlots: number;
}

interface Entry {
  state: number;
  score: number;
}

type Outcome = 'new' | 'better' | 'worse' | 'full';

interface Try {
  slot: number;
  outcome: Outcome;
  nextState: number;
  candidate: number;
}

interface LayerState {
  nums: number[];
  numSlots: number;
  /** Index of the number being placed, or null outside the loop. */
  index: number | null;
  current: Entry[];
  next: Entry[];
  /** Index into `current` of the state being expanded. */
  expanding: number | null;
  tries: Try[];
  /** Largest layer held at once so far (memory the method needs). */
  peak: number;
  answer: number | null;
}

const seat = (state: number, slot: number) => (state >> (2 * (slot - 1))) & 3;
const seats = (state: number, numSlots: number) => {
  const parts: number[] = [];
  for (let slot = 1; slot <= numSlots; slot++) parts.push(seat(state, slot));
  return parts.join('·');
};

function record({ nums, numSlots }: AndInput): Frame<LayerState>[] {
  let current: Entry[] = [{ state: 0, score: 0 }];
  let next: Entry[] = [];
  let index: number | null = null;
  let expanding: number | null = null;
  let tries: Try[] = [];
  let peak = 1;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<LayerState>(() => ({
    nums,
    numSlots,
    index,
    current: current.map((e) => ({ ...e })),
    next: next.map((e) => ({ ...e })),
    expanding,
    tries: tries.map((t) => ({ ...t })),
    peak,
    answer,
  }));

  emit(
    'INIT',
    `current={0:0}`,
    `Forward, layer by layer: current maps a seat mask (2 bits per slot) to the best score so far. Before any number is placed, only mask 0 (seats ${seats(0, numSlots)}) exists, with score 0.`,
    {},
  );

  nums.forEach((value, k) => {
    index = k;
    next = [];
    current.forEach((entry, at) => {
      expanding = at;
      tries = [];
      for (let slot = 1; slot <= numSlots; slot++) {
        const shift = 2 * (slot - 1);
        if (((entry.state >> shift) & 3) === 2) {
          tries.push({ slot, outcome: 'full', nextState: entry.state, candidate: entry.score });
          continue;
        }
        const nextState = entry.state + (1 << shift);
        const candidate = entry.score + (value & slot);
        const found = next.find((e) => e.state === nextState);
        if (!found) {
          next.push({ state: nextState, score: candidate });
          tries.push({ slot, outcome: 'new', nextState, candidate });
        } else if (candidate > found.score) {
          found.score = candidate;
          tries.push({ slot, outcome: 'better', nextState, candidate });
        } else {
          tries.push({ slot, outcome: 'worse', nextState, candidate });
        }
      }
      peak = Math.max(peak, current.length + next.length);
      const parts = tries.map((t) =>
        t.outcome === 'full'
          ? `slot ${t.slot} is full`
          : `slot ${t.slot}: ${entry.score} + (${value} AND ${t.slot}) = ${t.candidate} for ${seats(t.nextState, numSlots)}${t.outcome === 'new' ? '' : t.outcome === 'better' ? ' (better, kept)' : ' (no gain)'}`,
      );
      emit(
        'EXPAND',
        `${seats(entry.state, numSlots)}`,
        `${at === 0 ? `Place nums[${k}] = ${value}; next starts empty. ` : ''}From ${seats(entry.state, numSlots)} (score ${entry.score}): ${parts.join('; ')}.`,
        {},
      );
    });
    expanding = null;
    tries = [];
    const dropped = current.length;
    current = next;
    next = [];
    emit(
      'SWAP',
      `${current.length} states`,
      `Every state took nums[${k}] = ${value}. current = next: ${current.length} mask${current.length === 1 ? '' : 's'} with ${k + 1} placed replace the old ${dropped}, so only one layer is kept.`,
      {},
    );
  });

  index = null;
  let best = 0;
  for (const entry of current) if (entry.score > best) best = entry.score;
  answer = best;
  emit(
    'DONE',
    `${best}`,
    `All ${nums.length} numbers are placed. The best score in the last layer [${current.map((e) => e.score).join(', ')}] is ${best}, so the maximum AND sum is ${best}.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LayerState>) {
  const s = frame.state;
  const touched = new Map(s.tries.filter((t) => t.outcome !== 'full').map((t) => [t.nextState, t]));
  const best = s.answer;
  const curPointers: ArrayPointer[] =
    s.expanding !== null ? [{ i: s.expanding, label: 'state', tone: 'accent', place: 'above' }] : [];
  const curTone = (i: number) => {
    if (s.expanding === i) return 'found';
    if (best !== null && s.current[i]!.score === best) return 'found';
    if (s.expanding !== null && i < s.expanding) return 'visited';
    return '';
  };
  const nextTone = (i: number) => {
    const t = touched.get(s.next[i]!.state);
    if (!t) return 'match';
    return t.outcome === 'worse' ? 'bad' : 'found';
  };
  const value = s.index !== null ? s.nums[s.index] : null;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="place">
            <RailStat k="index" v={s.index ?? '—'} />
            <RailStat k="value" v={value ?? '—'} tone="accent" />
          </RailGroup>
          <RailGroup label="slots">
            {s.tries.length === 0 ? (
              <RailStat k="slot" v="—" />
            ) : (
              s.tries.map((t) => (
                <RailStat
                  key={t.slot}
                  k={`slot ${t.slot}`}
                  v={
                    t.outcome === 'full'
                      ? 'full'
                      : `${t.candidate}${t.outcome === 'worse' ? ' ✗' : ''}`
                  }
                  tone={t.outcome === 'worse' || t.outcome === 'full' ? undefined : 'good'}
                />
              ))
            )}
          </RailGroup>
          <RailGroup label="memory">
            <RailStat k="layers" v="2" />
            <RailStat k="peak" v={`${s.peak} states`} />
          </RailGroup>
          <RailResult
            label="answer"
            value={best ?? '…'}
            tone={best !== null ? 'good' : 'accent'}
          />
        </>
      }
    >
      <div className="flex flex-col" style={{ gap: 'var(--space-2, 8px)' }}>
        <div className="text-ink3" style={{ fontSize: 'var(--fs-2xs, 11px)' }}>
          current
        </div>
        <ArrayRow
          values={s.current.map((e) => e.score)}
          cellTone={curTone}
          pointers={curPointers}
          windowRange={null}
          label={(i) => seats(s.current[i]!.state, s.numSlots)}
        />
        <div className="text-ink3" style={{ fontSize: 'var(--fs-2xs, 11px)' }}>
          next
        </div>
        <ArrayRow
          values={s.next.length === 0 ? ['·'] : s.next.map((e) => e.score)}
          cellTone={s.next.length === 0 ? () => '' : nextTone}
          windowRange={null}
          pointerSpace={false}
          label={(i) => (s.next.length === 0 ? '' : seats(s.next[i]!.state, s.numSlots))}
        />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LayerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const fmt = (entries: Entry[]) =>
    entries.map((e) => `${seats(e.state, s.numSlots)}:${e.score}`).join(', ') || '—';
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="slots" v={s.numSlots} />
      <VizStatRow k="placing" v={s.index !== null ? `nums[${s.index}] = ${s.nums[s.index]}` : '—'} />
      <VizStatRow k="current" v={fmt(s.current)} />
      <VizStatRow k="next" v={fmt(s.next)} />
      <VizStatRow k="answer" v={s.answer ?? '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-72-maximum-and-sum-of-array';
export const approachId = 'iterative-slot-mask-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(N·S·3^S)',
  space: 'O(3^S)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LayerState | undefined;
    return { ok: true, label: `${s?.answer ?? 0}` };
  },
};
