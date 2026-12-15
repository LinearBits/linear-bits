import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn, createRecorder, vizText } from '@linear-anim/runtime';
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

interface SCInput {
  d: number[];
}

interface MaskState {
  d: number[];
  /** Indexes into d of the numbers with at least two set bits (active[k] is mask bit k). */
  active: number[];
  mask: number | null;
  /** Index into d of the number being unioned. */
  focus: number | null;
  /** The pair of bits just compared. */
  pair: [number, number] | null;
  parent: number[];
  width: number;
  components: number;
  masksDone: number;
  /** find() pairs tried across every mask — the rebuild cost of starting each subset from scratch. */
  unions: number;
  total: number;
  inactive: number;
  answer: number | null;
}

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

function record({ d = [] }: SCInput): Frame<MaskState>[] {
  const bitsByIndex = d.map(setBitsOf);
  const width = Math.max(1, ...bitsByIndex.flat().map((bit) => bit + 1));
  const active: number[] = [];
  let parent = Array.from({ length: 64 }, (_, bit) => bit);
  let mask: number | null = null;
  let focus: number | null = null;
  let pair: [number, number] | null = null;
  let components = 64;
  let masksDone = 0;
  let unions = 0;
  let total = 0;
  let inactive = 0;
  let answer: number | null = null;

  const { emit, frames } = createRecorder<MaskState>(() => ({
    d,
    active: active.slice(),
    mask,
    focus,
    pair,
    parent: parent.slice(0, width),
    width,
    components,
    masksDone,
    unions,
    total,
    inactive,
    answer,
  }));

  emit(
    'INIT',
    `${2 ** d.length} subsets`,
    `Sum the 64-node component counts over every subset of d = [${d.join(', ')}] — this time as a flat loop over bitmasks, rebuilding the DSU for each one. First, active = [].`,
  );

  for (let i = 0; i < d.length; i++) if (bitsByIndex[i]!.length >= 2) active.push(i);
  inactive = d.length - active.length;
  const subsets = 2 ** active.length;
  const activeValues = active.map((i) => d[i]).join(', ');
  const idle = d.filter((_, i) => bitsByIndex[i]!.length < 2).join(', ');
  emit(
    'SPLIT',
    inactive > 0 ? `set aside ${idle}` : `${subsets} masks`,
    inactive === 0
      ? `Every number has at least two set bits, so active = [${activeValues}], inactive = 0, and the loop runs mask = 0 … ${subsets - 1}.`
      : `${idle} ${inactive === 1 ? 'has' : 'have'} fewer than two set bits and never link${inactive === 1 ? 's' : ''} anything: active = [${activeValues}], inactive = ${inactive}. Loop mask = 0 … ${subsets - 1}, shift the sum left by ${inactive} at the end.`,
  );

  const subsetOf = (m: number) =>
    `{${active
      .filter((_, k) => m & (1 << k))
      .map((i) => d[i])
      .join(', ')}}`;

  for (let m = 0; m < subsets; m++) {
    mask = m;
    parent = Array.from({ length: 64 }, (_, bit) => bit);
    components = 64;
    focus = null;
    pair = null;
    emit(
      'MASK',
      `mask ${m.toString(2).padStart(active.length, '0')} → ${subsetOf(m)}`,
      m === 0
        ? `mask 0 picks no numbers. Reset parent to 64 lone bits, components = 64.`
        : `mask ${m.toString(2).padStart(active.length, '0')} picks ${subsetOf(m)}. Throw the last DSU away and reset parent to 64 lone bits, components = 64 — no work is shared between masks.`,
    );
    for (let k = 0; k < active.length; k++) {
      if ((m & (1 << k)) === 0) continue;
      const index = active[k]!;
      const bits = bitsByIndex[index]!;
      const first = bits[0]!;
      focus = index;
      for (const bit of bits.slice(1)) {
        const left = rootOf(parent, first);
        const right = rootOf(parent, bit);
        unions++;
        pair = [first, bit];
        if (left !== right) {
          parent[left] = right;
          components--;
          emit(
            'MERGE',
            `${d[index]}: union b${first}, b${bit}`,
            `${d[index]} links bits ${first} and ${bit}: roots ${left} and ${right} differ, so parent[${left}] = ${right} and components drops to ${components}.`,
          );
        } else {
          emit(
            'SAME',
            `${d[index]}: b${first}, b${bit} joined`,
            `${d[index]} links bits ${first} and ${bit}, but both already have root ${left} — nothing merges, components stays ${components}.`,
          );
        }
      }
    }
    total += components;
    masksDone++;
    focus = null;
    pair = null;
    emit(
      'COUNT',
      `+${components} → ${total}`,
      `Subset ${subsetOf(m)} has ${components} components, so total = ${total - components} + ${components} = ${total}.`,
    );
  }

  answer = total * 2 ** inactive;
  mask = null;
  emit(
    'DONE',
    `sum = ${answer}`,
    inactive > 0
      ? `All ${subsets} masks sum to ${total}; return total << ${inactive} = ${total} × ${2 ** inactive} = ${answer}, since every subset appears with and without ${inactive === 1 ? idle : 'each of ' + idle}.`
      : `All ${subsets} masks are counted: return total << 0 = ${answer}.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MaskState>) {
  const s = frame.state;
  const inMask = new Set(
    s.mask === null ? [] : s.active.filter((_, k) => (s.mask ?? 0) & (1 << k)),
  );
  const valueTone = (i: number) =>
    !s.active.includes(i) && s.active.length + s.inactive === s.d.length
      ? 'dead'
      : inMask.has(i)
        ? 'found'
        : '';
  const pointers: ArrayPointer[] =
    s.focus === null ? [] : [{ i: s.focus, label: 'union', tone: 'accent', place: 'above' }];
  const roots = Array.from({ length: s.width }, (_, bit) => rootOf(s.parent, bit));
  const sizes = new Map<number, number>();
  for (const root of roots) sizes.set(root, (sizes.get(root) ?? 0) + 1);
  const bitTone = (bit: number) =>
    s.pair?.includes(bit)
      ? frame.move.type === 'SAME'
        ? 'bad'
        : 'lo'
      : (sizes.get(roots[bit]!) ?? 0) > 1
        ? 'match'
        : '';
  const maskText =
    s.mask === null ? '—' : s.mask.toString(2).padStart(Math.max(1, s.active.length), '0');
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="mask">
            <RailStat k="mask" v={maskText} tone="accent" />
            <RailStat k="components" v={s.components} />
            <RailStat k="masks" v={`${s.masksDone}/${2 ** s.active.length}`} />
            <RailStat k="unions tried" v={s.unions} />
          </RailGroup>
          <RailGroup label="sum">
            <RailStat k="total" v={s.total} />
            <RailStat k="<< inactive" v={s.inactive} />
          </RailGroup>
          {s.answer !== null && <RailResult label="answer" value={s.answer} tone="good" />}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        d — green: picked by the mask, faded: fewer than two set bits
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

function Inspector({ frame }: InspectorProps<MaskState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="mask" v={s.mask ?? '—'} />
      <VizStatRow k="components" v={s.components} />
      <VizStatRow k="masks counted" v={`${s.masksDone} / ${2 ** s.active.length}`} />
      <VizStatRow k="unions tried" v={s.unions} />
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="inactive" v={s.inactive} />
    </VizInspector>
  );
}

export const manifestId = 'imp-1-subset-component';
export const approachId = 'iterative-subset-dsu';

export const simulator: AlternativeSimulator = {
  time: 'O(64·A·2^A)',
  space: 'O(64 + A)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaskState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no run' };
    return { ok: true, label: `sum = ${s.answer}` };
  },
};
