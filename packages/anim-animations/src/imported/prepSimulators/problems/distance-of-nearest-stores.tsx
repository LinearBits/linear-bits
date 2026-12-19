import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface GeoPoint {
  x: number;
  y: number;
}

interface NearestInput {
  stores: GeoPoint[];
  customers: GeoPoint[];
}

interface NearestState {
  stores: GeoPoint[];
  customers: GeoPoint[];
  ci: number | null; // index of customer currently being processed
  si: number | null; // index of store currently being compared
  d: number | null; // squared distance computed at this step
  best: number; // best (min) squared distance so far for the current customer (-1 = none)
  bestStore: number | null; // store index that owns the current best
  res: number[]; // finalized nearest squared distance per customer (-1 = unfilled)
  done: boolean;
}

const UNFILLED = -1;

// Squared Euclidean distance — matches distED in the Go solution (no sqrt).
function distED(a: GeoPoint, b: GeoPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

const fmtPt = (p: GeoPoint) => `(${p.x},${p.y})`;

function record({ stores, customers }: NearestInput): Frame<NearestState>[] {
  const res = new Array<number>(customers.length).fill(UNFILLED);

  const { emit, frames } = createPrepRecorder<NearestState>(() => ({
    stores,
    customers,
    ci: null,
    si: null,
    d: null,
    best: UNFILLED,
    bestStore: null,
    res: res.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `${customers.length} customers, ${stores.length} stores`,
    'For each customer, scan every store and keep the minimum squared distance. The best resets before the next customer.',
    {},
  );

  for (let i = 0; i < customers.length; i++) {
    const cust = customers[i]!;
    let best = UNFILLED;
    let bestStore: number | null = null;

    emit(
      'CUSTOMER',
      `customer ${i} ${fmtPt(cust!)}`,
      `Start customer ${i} at ${fmtPt(cust!)}. best is reset to ∞ (the code's −1 "nothing measured yet" marker) — nothing carries over from the previous customer.`,
      { ci: i, best, bestStore },
    );

    for (let j = 0; j < stores.length; j++) {
      const store = stores[j]!;
      const d = distED(cust!, store!);

      if (best < 0 || d < best) {
        const improved = best < 0;
        best = d;
        bestStore = j;
        emit(
          'IMPROVE',
          `best=${d}`,
          improved
            ? `Store ${j} ${fmtPt(store!)} is the first store measured: distance² = (${cust!.x}−${store!.x})² + (${cust!.y}−${store!.y})² = ${d}. Set best = ${d}.`
            : `Store ${j} ${fmtPt(store!)} gives distance² = ${d}, which is smaller than the previous best — update best = ${d} (store ${j} is now nearest so far).`,
          { ci: i, si: j, d, best, bestStore },
          'good',
        );
      } else {
        emit(
          'KEEP',
          `d=${d} ≥ ${best}`,
          `Store ${j} ${fmtPt(store!)} gives distance² = ${d}, which is not closer than the current best (${best}). Keep best unchanged.`,
          { ci: i, si: j, d, best, bestStore },
        );
      }
    }

    res[i]! = best;
    emit(
      'RECORD',
      `res[${i}]=${best}`,
      `All stores checked for customer ${i}. The nearest store is store ${bestStore} with squared distance ${best}, so res[${i}] = ${best}.`,
      { ci: i, best, bestStore, res: res.slice() },
      'good',
    );
  }

  emit(
    'DONE',
    `[${res.join(', ')}]`,
    `Every customer is resolved. The result array of nearest squared distances is [${res.join(', ')}].`,
    { res: res.slice(), done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<NearestState>) {
  const s = frame.state;
  // Board = the store timeline. Each cell shows the store coordinate.
  const cells = s.stores.map((p) => fmtPt(p));
  const pointers: ArrayPointer[] = [];
  if (s.si !== null) pointers.push({ i: s.si, label: 'check', tone: 'accent', place: 'above' });
  if (s.bestStore !== null)
    pointers.push({ i: s.bestStore, label: 'nearest', tone: 'good', place: 'below' });

  const tone = (i: number) => (s.bestStore === i ? 'found' : s.si === i ? 'match' : '');

  const cust = s.ci !== null ? s.customers[s.ci]! : null;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        customer{' '}
        <span className="font-mono text-ink">
          {s.ci !== null ? `${s.ci} ${fmtPt(s.customers[s.ci]!)}` : '—'}
        </span>
        {cust && (
          <>
            {' · '}best d² = <span className="font-mono text-ink">{s.best < 0 ? '∞' : s.best}</span>
            {s.d !== null && (
              <>
                {' · '}this d² = <span className="font-mono text-ink">{s.d}</span>
              </>
            )}
          </>
        )}
      </div>
      <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        stores (index = store id, value = coordinate)
      </div>
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        res [{s.res.map((v) => (v === UNFILLED ? '·' : v)).join(', ')}]
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ [{s.res.join(', ')}]</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<NearestState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cust = s.ci !== null ? s.customers[s.ci]! : null;
  const store = s.si !== null ? s.stores[s.si]! : null;
  return (
    <VizInspector>
      <VizStatRow k="customer i" v={s.ci ?? '—'} />
      <VizStatRow k="customer pt" v={cust ? fmtPt(cust) : '—'} />
      <VizStatRow k="store j" v={s.si ?? '—'} />
      <VizStatRow k="store pt" v={store ? fmtPt(store) : '—'} />
      <VizStatRow k="this d²" v={s.d ?? '—'} />
      <VizStatRow k="best d²" v={s.best < 0 ? '∞' : s.best} />
      <VizStatRow k="nearest store" v={s.bestStore ?? '—'} />
      <VizStatRow
        k="filled"
        v={`${s.res.filter((v) => v !== UNFILLED).length}/${s.customers.length}`}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-distance-of-nearest-stores';
export const title = 'Distance of nearest stores';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Stores are (0,0) and (4,0). Customers are (1,1) and (3,2). What is returned?',
    choices: [
      { label: '[2, 5]. (1,1) is 2 from (0,0), and (3,2) is 5 from (4,0)', correct: true },
      { label: '[10, 13]. Each customer keeps the farther store' },
      { label: '[2, 2]. The first customer’s best is reused' },
      { label: '[1.41, 2.24]. Each squared distance is replaced by its square root' },
    ],
    explain:
      'Squared distance is dx² + dy². The first nearer store is 2. The second nearer store is 5.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Customer (1,1) has measured 2 against (0,0). What happens next?',
    choices: [
      {
        label: 'Store (4,0) gives 10 (best stays 2); customer (3,2) updates 13 down to 5',
        correct: true,
      },
      { label: 'Replace 2 with 10. The later store always wins' },
      { label: 'Stop after store (0,0). Customer (3,2) records 13' },
      { label: 'Add the two distances, so customer (1,1) records 12' },
    ],
    explain: 'A larger squared distance is ignored. The next customer resets, then 5 replaces 13.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Customer (1,1) has recorded 2. Before customer (3,2) is scanned, what is the best?',
    choices: [
      { label: 'Empty. Customer (3,2) has not measured a store yet', correct: true },
      { label: 'Still 2. The next customer starts from the previous best' },
      { label: 'Already 5. The second customer is finished before its scan' },
      { label: 'One shared best. Only the global minimum is kept' },
    ],
    explain: 'Each customer starts with no measurement. The recorded 2 stays in the result.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The best of 2 is still set when customer (3,2) starts. What goes wrong?',
    choices: [
      {
        label: '13 and 5 both lose to 2, so the result is [2, 2] instead of [2, 5]',
        correct: true,
      },
      { label: 'Nothing. A smaller best from an earlier customer is still valid' },
      { label: 'Taking square roots would make 5 beat 2, so the carry is harmless' },
      { label: 'Sorting the stores by x would still pick store (4,0) for both customers' },
    ],
    explain:
      'The best is per customer. 5 is larger than 2, so a carried best hides the real nearest store.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Every customer checks every store once, and only the current best is stored. What is the cost?',
    choices: [
      { label: 'O(s * c) time and O(1) space', correct: true },
      { label: 'O(c log s) time and O(1) space — the stores are binary-searched' },
      { label: 'O(s * c) time and O(s * c) space — a distance matrix is stored' },
      { label: 'O(s + c) time and O(1) space — each point is visited once' },
    ],
    explain: 'There are c customers and s stores, and each pair is measured once.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'dns1',
      label: '2 stores, 2 customers',
      value: {
        stores: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
        ],
        customers: [
          { x: 1, y: 1 },
          { x: 3, y: 2 },
        ],
      },
    },
    {
      id: 'dns2',
      label: '3 stores, 3 customers',
      value: {
        stores: [
          { x: 0, y: 0 },
          { x: 5, y: 5 },
          { x: 2, y: 1 },
        ],
        customers: [
          { x: 1, y: 0 },
          { x: 4, y: 4 },
          { x: 2, y: 2 },
        ],
      },
    },
  ] satisfies SampleInput<NearestInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as NearestState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: true, label: `[${s.res.join(', ')}]` };
  },
};
