import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface AndInput {
  nums: number[];
  numSlots: number;
}

interface AndState {
  nums: number[];
  numSlots: number;
  // Only the masks the recursion visits, in increasing mask order — keeps the row tiny.
  masks: number[]; // mask value at each visible cell
  dp: number[]; // memo[mask]: best AND-sum of the numbers still to place (-1 = not yet stored)
  cur: number | null; // index into masks of the cell just finalised
  done: boolean;
  answer: number | null;
}

const NEG = -1;

// Mirror the Go encoding EXACTLY: 2 bits per slot, slot occupancy = (state >> 2*(slot-1)) & 3.
const occ = (state: number, slot: number) => (state >> (2 * (slot - 1))) & 3;
// "1·0" style occupancy triple for a mask (how many numbers sit in slot 1, 2, …).
const occString = (state: number, numSlots: number) => {
  const parts: number[] = [];
  for (let s = 1; s <= numSlots; s++) parts.push(occ(state, s));
  return parts.join('·');
};

function record({ nums, numSlots }: AndInput): Frame<AndState>[] {
  const n = nums.length;
  // Run the code's recursion once, logging each state as it is finalised
  // (post-order, exactly when the code writes memo[state]).
  type Event =
    | { kind: 'BASE'; state: number }
    | {
        kind: 'FILL';
        state: number;
        idx: number;
        slot: number;
        next: number;
        rest: number;
        res: number;
      };
  const events: Event[] = [];
  const memo = new Map<number, number>();
  const seen = new Set<number>();
  const based = new Set<number>();
  const bt = (idx: number, state: number): number => {
    seen.add(state);
    if (idx === n) {
      if (!based.has(state)) {
        based.add(state);
        events.push({ kind: 'BASE', state });
      }
      return 0;
    }
    const hit = memo.get(state);
    if (hit !== undefined) return hit;
    let res = 0;
    let slotIn = 0;
    let nextIn = -1;
    let restIn = 0;
    for (let slot = 1; slot <= numSlots; slot++) {
      if (occ(state, slot) < 2) {
        const next = state + (1 << (2 * (slot - 1)));
        const rest = bt(idx + 1, next);
        const val = (nums[idx]! & slot) + rest;
        if (val > res || nextIn < 0) {
          if (val > res) res = val;
          slotIn = slot;
          nextIn = next;
          restIn = rest;
        }
      }
    }
    memo.set(state, res);
    events.push({ kind: 'FILL', state, idx, slot: slotIn, next: nextIn, rest: restIn, res });
    return res;
  };
  const total = bt(0, 0);

  // Every state the recursion touched, in increasing mask order — keeps the row tiny.
  const masks = [...seen].sort((a, b) => a - b);
  const position = new Map(masks.map((m, k) => [m, k]));
  const visible = new Array<number>(masks.length).fill(NEG);
  const { emit, frames } = createRecorder<AndState>(() => ({
    nums: nums,
    numSlots: numSlots,
    masks: masks.slice(),
    dp: visible.slice(),
    cur: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n} nums, ${numSlots} slots`,
    `Place each of [${nums.join(', ')}] in slots 1…${numSlots}, at most 2 per slot, maximising Σ (num AND slot). A mask packs each slot's seat count into 2 bits; memo[mask] = best sum for the numbers not yet placed.`,
    { cur: null, answer: null },
  );

  for (const event of events) {
    const k = position.get(event.state)!;
    if (event.kind === 'BASE') {
      visible[k] = 0;
      emit(
        'BASE',
        `seats ${occString(event.state, numSlots)}`,
        `Seats ${occString(event.state, numSlots)} hold all ${n} numbers, so idx == len(nums): nothing is left to place and the call returns 0.`,
        { cur: k, answer: null },
      );
      continue;
    }
    visible[k] = event.res;
    const x = nums[event.idx]!;
    emit(
      'FILL',
      `memo[${event.state}]=${event.res}`,
      `Seats ${occString(event.state, numSlots)}: next is nums[${event.idx}] = ${x}. Best is slot ${event.slot}: (${x} AND ${event.slot} = ${x & event.slot}) + best after it (${event.rest}) = ${event.res}, so memo[${event.state}] = ${event.res}.`,
      { cur: k, answer: null },
    );
  }

  emit(
    'DONE',
    `${total}`,
    `memo[0] (no number placed yet) = ${total}, the best sum for all ${n} numbers, so the first call returns the maximum AND sum ${total}.`,
    { cur: position.get(0) ?? null, answer: total, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<AndState>) {
  const s = frame.state;
  const cells = s.dp.map((v) => (v === NEG ? '·' : v));
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null)
    pointers.push({ i: s.cur, label: `mask ${s.masks[s.cur]}`, tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.cur === i) return 'found';
    return s.dp[i] !== NEG ? 'match' : '';
  };
  const mask = s.cur !== null ? s.masks[s.cur] : null;
  const dpVal = s.cur !== null && s.dp[s.cur] !== NEG ? s.dp[s.cur] : null;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="current">
            <RailStat k="mask" v={mask ?? '—'} tone={mask !== null ? 'accent' : undefined} />
            <RailStat k="occ" v={mask !== null ? occString(mask!, s.numSlots) : '—'} />
            <RailStat k="memo" v={dpVal ?? '—'} />
          </RailGroup>
          {s.answer !== null ? (
            <RailResult label="answer" value={s.answer} tone="good" />
          ) : (
            <RailResult label="answer" value="…" tone="accent" />
          )}
        </>
      }
    >
      <ArrayRow
        values={cells}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={(i) => occString(s.masks[i]!, s.numSlots)}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<AndState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const mask = s.cur !== null ? s.masks[s.cur] : null;
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="slots" v={s.numSlots} />
      <VizStatRow k="current mask" v={mask ?? '—'} />
      <VizStatRow k="occupancy" v={mask !== null ? occString(mask!, s.numSlots) : '—'} />
      <VizStatRow k="memo[mask]" v={s.cur !== null && s.dp[s.cur] !== NEG ? s.dp[s.cur] : '—'} />
      <VizStatRow k="answer" v={s.answer !== null ? s.answer : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-72-maximum-and-sum-of-array';
export const title = 'Maximum AND Sum of Array';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'n6s3',
      label: 'nums [1..6], 3 slots (answer 9)',
      value: { nums: [1, 2, 3, 4, 5, 6], numSlots: 3 },
    },
    {
      id: 'n3s2',
      label: 'nums [2, 3, 2], 2 slots (answer 5)',
      value: { nums: [2, 3, 2], numSlots: 2 },
      hint: 'Answer 5: 3 goes to slot 1 (3 AND 1 = 1) and both 2s to slot 2 (2 + 2). Only 3 of the 4 seats fill, so the all-full mask is never reached. Greedily giving 3 the richer slot 2 scores 4, and letting a slot take a third number scores 6.',
    },
  ] satisfies SampleInput<AndInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AndState | undefined;
    const v = s?.answer ?? 0;
    return { ok: true, label: `${v}` };
  },
};
