import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn, createRecorder, vizText } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  RailGroup,
  RailResult,
  RailStat,
  VizStage,
} from '@linear-anim/runtime';

interface SCInput {
  /** The numbers; bit b of a chosen number is node b of a 64-node graph. */
  d: number[];
}

interface SCState {
  d: number[];
  /** Indexes into d of the numbers with at least two set bits. */
  active: number[];
  /** Indexes into d of the numbers in the current subset. */
  chosen: number[];
  /** Index into d of the number just taken. */
  focus: number | null;
  /** DSU parents for bits 0..width-1; higher bits never change. */
  parent: number[];
  width: number;
  /** Components of the 64-node graph for the current subset. */
  components: number;
  leaves: number;
  /** Sum of component counts over the subsets of the active numbers counted so far. */
  total: number;
  /** How many numbers have fewer than two set bits. */
  shift: number;
  /** Bit graph of the current subset over bits 0..width-1: each chosen number links its set bits in a chain. */
  adj: number[][];
  answer: number | null;
  done: boolean;
}

/** Set-bit positions of a non-negative integer, lowest first (exact up to 2^53). */
function setBitsOf(value: number): number[] {
  const bits: number[] = [];
  for (let bit = 0; bit < 53 && 2 ** bit <= value; bit++) {
    if (Math.floor(value / 2 ** bit) % 2 === 1) bits.push(bit);
  }
  return bits;
}

function rootOf(parent: readonly number[], bit: number): number {
  let x = bit;
  while (parent[x] !== x) x = parent[x]!;
  return x;
}

function bitGraph(
  width: number,
  bitsByIndex: readonly (readonly number[])[],
  chosen: readonly number[],
): number[][] {
  const adj = Array.from({ length: width }, () => new Set<number>());
  for (const index of chosen) {
    const bits = bitsByIndex[index] ?? [];
    for (let k = 1; k < bits.length; k++) {
      adj[bits[k - 1]!]!.add(bits[k]!);
      adj[bits[k]!]!.add(bits[k - 1]!);
    }
  }
  return adj.map((neighbours) => [...neighbours].sort((a, b) => a - b));
}

function subsetText(d: readonly number[], chosen: readonly number[]): string {
  return `{${chosen.map((i) => d[i]).join(', ')}}`;
}

function record({ d = [] }: SCInput): Frame<SCState>[] {
  const bitsByIndex = d.map(setBitsOf);
  const active = d.map((_, i) => i).filter((i) => bitsByIndex[i]!.length >= 2);
  const shift = d.length - active.length;
  const width = Math.max(1, ...bitsByIndex.flat().map((bit) => bit + 1));
  const subsets = 2 ** active.length;

  let parent = Array.from({ length: width }, (_, bit) => bit);
  let components = 64;
  const chosen: number[] = [];
  let focus: number | null = null;
  let leaves = 0;
  let total = 0;

  const { emit, frames } = createRecorder<SCState>(() => ({
    d,
    active,
    chosen: chosen.slice(),
    focus,
    parent: parent.slice(),
    width,
    components,
    leaves,
    total,
    shift,
    adj: bitGraph(width, bitsByIndex, chosen),
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `${2 ** d.length} subsets`,
    `Each subset of d = [${d.join(', ')}] makes a graph on 64 bit positions; a chosen number links its own set bits. Sum the component counts of all ${2 ** d.length} subsets — first collect into active the numbers that can link anything.`,
  );

  const activeValues = active.map((i) => d[i]).join(', ');
  const idle = d.filter((_, i) => bitsByIndex[i]!.length < 2).join(', ');
  if (shift > 0) {
    emit(
      'SPLIT',
      `set aside ${idle}`,
      shift === 1
        ? `${idle} has fewer than two set bits and never links anything, so it only doubles the number of subsets: enumerate the ${subsets} subsets of [${activeValues}] and double the sum at the end.`
        : `${idle} have fewer than two set bits and never link anything, so each only doubles the number of subsets: enumerate the ${subsets} subsets of [${activeValues}] and multiply the sum by 2^${shift} at the end.`,
    );
  } else {
    emit(
      'SPLIT',
      `${subsets} subsets`,
      `Every number has at least two set bits, so all ${subsets} subsets of [${activeValues}] are enumerated: skip a number, or take it and union its bits in a copy of the 64-slot DSU.`,
    );
  }

  const visit = (k: number, dsu: number[], count: number): void => {
    if (k === active.length) {
      leaves += 1;
      total += count;
      parent = dsu;
      components = count;
      focus = null;
      emit(
        'COUNT',
        `+${count} → ${total}`,
        chosen.length === 0
          ? `The empty subset links nothing, so all 64 bits stand alone: 64 components, running total ${total}.`
          : `Subset ${subsetText(d, chosen)} is complete: its 64-node graph has ${count} components, so the running total becomes ${total}.`,
      );
      return;
    }
    visit(k + 1, dsu, count);

    const index = active[k]!;
    const bits = bitsByIndex[index]!;
    const next = dsu.slice();
    let nextCount = count;
    const steps: string[] = [];
    for (const bit of bits.slice(1)) {
      const a = rootOf(next, bits[0]!);
      const b = rootOf(next, bit);
      if (a !== b) {
        next[a] = b;
        nextCount -= 1;
        steps.push(`bits ${bits[0]} and ${bit} merge`);
      } else {
        steps.push(`bits ${bits[0]} and ${bit} are already connected, so nothing merges`);
      }
    }
    chosen.push(index);
    parent = next;
    components = nextCount;
    focus = index;
    emit(
      'TAKE',
      `take ${d[index]}`,
      `Take ${d[index]} (bits ${bits.join(', ')}) into a copy of the DSU: ${steps.join('; ')} → ${nextCount} components for ${subsetText(d, chosen)} so far.`,
    );
    visit(k + 1, next, nextCount);
    chosen.pop();
  };

  visit(0, parent, 64);

  const answer = total * 2 ** shift;
  focus = null;
  emit(
    'DONE',
    `sum = ${answer}`,
    shift > 0
      ? `All ${subsets} subsets of [${activeValues}] sum to ${total}; ${idle} ${shift === 1 ? 'doubles' : `multiply`} that, since each subset appears with and without ${shift === 1 ? 'it' : 'each of them'}: ${total} × ${2 ** shift} = ${answer}.`
      : `All ${subsets} subsets are counted: the component counts sum to ${answer}.`,
    { answer, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SCState>) {
  const s = frame.state;
  const taken = new Set(s.chosen);
  const valueTone = (i: number) => (!s.active.includes(i) ? 'dead' : taken.has(i) ? 'found' : '');
  const pointers: ArrayPointer[] =
    s.focus === null ? [] : [{ i: s.focus, label: 'take', tone: 'accent', place: 'above' }];
  const roots = Array.from({ length: s.width }, (_, bit) => rootOf(s.parent, bit));
  const sizes = new Map<number, number>();
  for (const root of roots) sizes.set(root, (sizes.get(root) ?? 0) + 1);
  const focusBits = s.focus === null ? [] : setBitsOf(s.d[s.focus] ?? 0);
  const bitTone = (bit: number) =>
    focusBits.includes(bit) ? 'lo' : (sizes.get(roots[bit]!) ?? 0) > 1 ? 'match' : '';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="subset">
            <RailStat k="chosen" v={subsetText(s.d, s.chosen)} tone="accent" />
            <RailStat k="components" v={s.components} />
            <RailStat k="subsets" v={`${s.leaves}/${2 ** s.active.length}`} />
          </RailGroup>
          <RailGroup label="sum">
            <RailStat k="total" v={s.total} />
            <RailStat k="× 2^shift" v={s.shift} />
          </RailGroup>
          {s.done && <RailResult label="answer" value={s.answer ?? '—'} tone="good" />}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        d — green: in the subset, faded: fewer than two set bits
      </div>
      <ArrayRow values={s.d} cellTone={valueTone} pointers={pointers} windowRange={null} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        bits 0–{s.width - 1}, each showing its DSU root (bits {s.width}–63 always stand alone)
      </div>
      <ArrayRow
        values={roots}
        cellTone={bitTone}
        label={(bit) => `b${bit}`}
        windowRange={null}
        pointerSpace={false}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SCState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="subset" v={subsetText(s.d, s.chosen)} />
      <VizStatRow k="components" v={s.components} />
      <VizStatRow k="subsets counted" v={`${s.leaves} / ${2 ** s.active.length}`} />
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="shift" v={s.shift} />
    </VizInspector>
  );
}

// The classic sample: 2 has one set bit; 5 = bits {0,2} and 9 = bits {0,3} share bit 0.
const G3: SCInput = { d: [2, 5, 9] };

// 3, 6, 5 pairwise share bits 0–2, so the full subset merges only twice; 0 links nothing.
const G2: SCInput = { d: [3, 6, 5, 0] };

export const manifestId = 'imp-1-subset-component';
export const title = 'Subset Component';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'g3',
      label: 'd = [2, 5, 9]',
      value: G3,
      hint: '2 has a single set bit, so only the subsets of [5, 9] need counting: 64 + 63 + 63 + 62 = 252, doubled for 2 → 504.',
    },
    {
      id: 'g2',
      label: 'd = [3, 6, 5, 0]',
      value: G2,
      hint: '3, 6 and 5 share bits 0–2 in pairs, so {3, 6, 5} still has 62 components, not 61: the eight subsets sum to 501, doubled for 0 → 1002.',
    },
  ] satisfies SampleInput<SCInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SCState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no run' };
    return { ok: true, label: `sum = ${s.answer}` };
  },
};
