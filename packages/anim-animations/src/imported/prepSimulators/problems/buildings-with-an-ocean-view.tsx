import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { QueueTape } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface BuildingsInput {
  heights: number[];
}

interface BuildingsState {
  heights: number[];
  i: number | null; // current building under inspection (scanning right→left)
  maxH: number; // tallest building seen so far to the right
  view: boolean[]; // view[k]! = building k has an ocean view
  resRev: number[]; // indices collected so far, in reverse (right→left) order
  result: number[] | null; // final answer (left→right), only on the last frame
  done: boolean;
}

function record({ heights }: BuildingsInput): Frame<BuildingsState>[] {
  const n = heights.length;
  const view = new Array<boolean>(n).fill(false);
  const resRev: number[] = [];
  let maxH = 0;

  const { emit, frames } = createPrepRecorder<BuildingsState>(() => ({
    heights,
    i: null,
    maxH,
    view: view.slice(),
    resRev: resRev.slice(),
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Scan from the ocean. A building taller than every one already seen has a view. Reverse the indices at the end.',
    { i: null },
  );

  for (let i = n - 1; i >= 0; i--) {
    emit(
      'SCAN',
      `i=${i}, maxH=${maxH}`,
      i === n - 1
        ? `Look at building ${i} (height ${heights[i]!}), the one nearest the ocean. Nothing stands to its right, so maxH is still its starting value 0 (every height is at least 1).`
        : `Look at building ${i} (height ${heights[i]!}). Compare it against maxH = ${maxH}, the tallest building anywhere to its right.`,
      { i },
    );
    if (heights[i]! > maxH) {
      view[i]! = true;
      resRev.push(i);
      const prevMax = maxH;
      maxH! = heights[i]!;
      emit(
        'VIEW',
        `+${i}`,
        `${heights[i]!} > ${prevMax}, so nothing to the right blocks building ${i} — it has an ocean view. Record index ${i} and raise maxH to ${maxH}.`,
        { i, view: view.slice(), resRev: resRev.slice() },
        'good',
      );
    } else {
      emit(
        'BLOCKED',
        `${heights[i]!}≤${maxH}`,
        heights[i]! === maxH
          ? `${heights[i]!} ≤ ${maxH}: an equally tall building to the right already blocks the view (everything to the right must be strictly shorter), so building ${i} is skipped.`
          : `${heights[i]!} ≤ ${maxH}: a building of height ${maxH} to the right blocks the view, so building ${i} is skipped.`,
        { i },
        'bad',
      );
    }
  }

  const result = resRev.slice().reverse();
  emit(
    'DONE',
    `[${result.join(',')}]`,
    `Scan complete. We collected the view-having indices right-to-left, so reverse them into ascending order: [${result.join(', ')}]. These are the buildings with an ocean view.`,
    { i: null, result, done: true },
    'good',
  );

  return frames;
}

function View({ frame, compact }: PluginViewProps<BuildingsState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.done && s.result?.includes(i)) return 'found';
    if (s.i === i) return 'match';
    if (s.view[i]!) return 'found';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        ocean is to the right → · maxH = <span className="font-mono text-ink">{s.maxH}</span>
      </div>
      <ArrayRow values={s.heights} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>height per building (index below)</div>
      <div className="mt-1">
        <QueueTape items={s.resRev} label="collected (reverse) · " />
      </div>
      {!compact && s.result && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → [{s.result.join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<BuildingsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="heights[i]" v={s.i !== null ? s.heights[s.i]! : '—'} />
      <VizStatRow k="maxH" v={s.maxH} />
      <VizStatRow k="views so far" v={s.resRev.length} />
      <VizStatRow k="result" v={s.result ? `[${s.result.join(', ')}]` : s.done ? 'none' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-buildings-with-an-ocean-view';
export const title = 'Buildings With an Ocean View';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The heights are [4, 2, 3, 1]. Which buildings see the ocean?',
    choices: [
      { label: '[0, 2, 3]. Index 1 is blocked by the 3', correct: true },
      { label: '[0, 1, 2, 3]. Every building sees' },
      { label: '[3, 2, 0]. The scan order is the answer' },
      { label: '[0]. Only the tallest building counts' },
    ],
    explain:
      'From the right: 1 sees, 3 sees, 2 is shorter than 3, and 4 sees. Reverse into [0, 2, 3].',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Index 3 recorded height 1. The scan reaches index 2, height 3. What happens?',
    choices: [
      { label: 'Record 2 and set maxH to 3', correct: true },
      { label: 'Skip it. 1 is closer to the ocean' },
      { label: 'Record index 1 next' },
      { label: 'Stop. The nearest building is enough' },
    ],
    explain: '3 is strictly taller than every building already seen toward the ocean.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Index 2 of [4, 2, 3, 1] was just recorded. What is true before the scan continues?',
    choices: [
      { label: 'maxH is 3, and the collected indices are 3, then 2', correct: true },
      { label: 'The answer [0, 2, 3] has already been returned' },
      { label: 'maxH is 2' },
      { label: 'Index 3 was dropped because a taller building appeared' },
    ],
    explain:
      'A later taller building does not erase a view that was already clear. Reverse only at the end.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The heights are [4, 3, 2, 3, 1]. Index 3 set maxH to 3, and index 1 is also 3. Is index 1 recorded?',
    choices: [
      { label: 'No. The answer is [0, 3, 4]. An equal height blocks', correct: true },
      { label: 'Yes. Equal heights both see, so the answer includes 1' },
      { label: 'Index 3 is dropped once index 1 matches it' },
      { label: 'Only index 4 is returned' },
    ],
    explain:
      'Every building to the right must be strictly shorter. Comparing with >= adds index 1 and returns [0, 1, 3, 4].',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each building is visited once and the view indices are stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — every pair of buildings is compared' },
      { label: 'O(n) time and O(1) space — only maxH is stored' },
      { label: 'O(1) time — the rightmost building is enough' },
    ],
    explain: 'The scan is one pass. The result list holds up to one index per building.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'boa1', label: '[4,2,3,1]', value: { heights: [4, 2, 3, 1] } },
    { id: 'boa2', label: '[1,3,2,4]', value: { heights: [1, 3, 2, 4] } },
    {
      id: 'boa3',
      label: '[4,3,2,3,1]',
      value: { heights: [4, 3, 2, 3, 1] },
      hint: 'Expected [0,3,4]: building 1 (height 3) is blocked by the equally tall building 3, because every building to its right must be strictly shorter. Comparing with ≥ would wrongly add index 1.',
    },
  ] satisfies SampleInput<BuildingsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BuildingsState | undefined;
    const r = s?.result ?? [];
    return { ok: true, label: `[${r.join(',')}]` };
  },
};
