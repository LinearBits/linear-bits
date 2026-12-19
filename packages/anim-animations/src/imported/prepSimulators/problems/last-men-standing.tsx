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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface LastMenInput {
  n: number; // people standing in the circle, numbered 1..n
  k: number; // every k-th person is eliminated
}

interface LastMenState {
  n: number;
  k: number;
  // ring of person labels still alive, in walking order. ringOrder[curIdx]! is `cur`.
  ring: number[];
  curIdx: number | null; // position of `cur` within ring
  doomedIdx: number | null; // position of cur.Next (the person about to be removed)
  eliminated: number[]; // person labels dropped so far, in order
  survivor: number | null; // final answer once known
  done: boolean;
}

function record({ n, k }: LastMenInput): Frame<LastMenState>[] {
  const { emit, frames } = createPrepRecorder<LastMenState>(() => ({
    n: n,
    k: k,
    ring: [],
    curIdx: null,
    doomedIdx: null,
    eliminated: [],
    survivor: null,
    done: false,
  }));

  // Build the initial circle 1..n (mirrors the linked-list construction in Go).
  const ring: number[] = [];
  for (let i = 1; i <= n; i++) ring.push(i);
  const eliminated: number[] = [];

  emit(
    'INIT',
    `n=${n}, k=${k}`,
    `Josephus circle: ${n} people stand in a ring numbered 1..${n}. Counting starts at person 1 and the person counted ${k} is eliminated; the next count starts with the person after them, until one survivor remains. We simulate a circular linked list where cur walks k−1 steps then drops cur.Next.`,
    {
      ring: ring.slice(),
      curIdx: null,
      doomedIdx: null,
      eliminated: eliminated.slice(),
      survivor: null,
    },
  );

  // Edge case from the Go: a single person is the survivor immediately.
  if (n === 1) {
    emit(
      'DONE',
      'survivor 1',
      `Only one person stands, so person 1 is the last one standing without any elimination.`,
      {
        ring: ring.slice(),
        curIdx: 0,
        doomedIdx: null,
        eliminated: eliminated.slice(),
        survivor: 1,
        done: true,
      },
      'good',
    );
    return frames;
  }

  // Like the Go, cur starts on the tail (person n), the node just before person 1,
  // so the first count begins at person 1.
  let cur = n - 1;
  emit(
    'START',
    `cur = ${n}`,
    k === 1
      ? `Park cur on person ${n}, the tail that links back to person 1, so the first count starts at person 1. With k = 1 cur never moves (k−1 = 0 steps): each round splices out cur.Next, the person counted 1.`
      : `Park cur on person ${n}, the tail that links back to person 1, so the first count starts at person 1. Each round cur advances k−1 = ${k - 1} step(s), landing on the person counted ${k - 1}, then splices out cur.Next — the person counted ${k}.`,
    {
      ring: ring.slice(),
      curIdx: cur,
      doomedIdx: null,
      eliminated: eliminated.slice(),
      survivor: null,
    },
  );

  // Loop while more than one person remains (Go: for cur.Next != cur).
  while (ring.length > 1) {
    // Advance cur by k-1 steps around the ring (Go inner loop i=1; i<k).
    for (let i = 1; i < k; i++) {
      cur = (cur + 1) % ring.length;
      emit(
        'WALK',
        `step ${i}/${k - 1} → ${ring[cur]!}`,
        `Counting: advance cur one position to person ${ring[cur]!} (step ${i} of ${k - 1}). After all k−1 steps, cur.Next will be the person we eliminate.`,
        {
          ring: ring.slice(),
          curIdx: cur,
          doomedIdx: null,
          eliminated: eliminated.slice(),
          survivor: null,
        },
      );
    }

    // cur.Next is the victim — the next person clockwise.
    const doomedIdx = (cur + 1) % ring.length;
    const victim = ring[doomedIdx]!;
    emit(
      'MARK',
      `drop ${victim}`,
      `cur is on person ${ring[cur]!}; the very next person, ${victim}, is counted ${k} and gets eliminated. In the list this is cur.Next = cur.Next.Next.`,
      {
        ring: ring.slice(),
        curIdx: cur,
        doomedIdx,
        eliminated: eliminated.slice(),
        survivor: null,
      },
      'bad',
    );

    // Splice the victim out (Go: cur.Next = cur.Next.Next).
    eliminated.push(victim!);
    ring.splice(doomedIdx, 1);
    // Removing an element before/at cur shifts cur's index; victim was after cur
    // unless it wrapped to index 0. Recompute cur's position by its label.
    cur = ring.indexOf(curLabelAfterSplice(ring, cur, doomedIdx));

    emit(
      'REMOVE',
      `${ring.length} left`,
      ring.length === 1
        ? `Person ${victim} leaves the circle. 1 person remains: cur.Next now points back at cur itself, so the loop stops.`
        : `Person ${victim} leaves the circle. ${ring.length} people remain. cur stays on person ${ring[cur]!}, so the next count starts with person ${ring[(cur + 1) % ring.length]!}.`,
      {
        ring: ring.slice(),
        curIdx: cur,
        doomedIdx: null,
        eliminated: eliminated.slice(),
        survivor: ring.length === 1 ? ring[0]! : null,
      },
    );
  }

  const survivor = ring[0]!;
  emit(
    'DONE',
    `survivor ${survivor}`,
    `One person is left: person ${survivor} is the last one standing. With n=${n}, k=${k} the answer is ${survivor}.`,
    {
      ring: ring.slice(),
      curIdx: 0,
      doomedIdx: null,
      eliminated: eliminated.slice(),
      survivor: survivor,
      done: true,
    },
    'good',
  );
  return frames;
}

// After splicing out doomedIdx, find where cur ended up. cur was at index `curIdx`
// in the pre-splice ring. If the removed index was <= curIdx, cur shifts left by 1;
// otherwise it is unchanged. (doomedIdx == 0 happens only when the victim wrapped.)
function curLabelAfterSplice(postRing: number[], curIdxPre: number, doomedIdxPre: number): number {
  const adjusted = doomedIdxPre <= curIdxPre ? curIdxPre - 1 : curIdxPre;
  const clamped = ((adjusted % postRing.length) + postRing.length) % postRing.length;
  return postRing[clamped]!;
}

function View({ frame }: PluginViewProps<LastMenState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.curIdx !== null)
    pointers.push({ i: s.curIdx, label: 'cur', tone: 'accent', place: 'above' });
  if (s.doomedIdx !== null)
    pointers.push({ i: s.doomedIdx, label: 'drop', tone: 'bad', place: 'below' });

  const tone = (i: number) => {
    if (s.survivor !== null && s.ring[i]! === s.survivor) return 'found';
    if (s.doomedIdx === i) return 'dead';
    if (s.curIdx === i) return 'match';
    return '';
  };

  const cur = s.curIdx !== null ? s.ring[s.curIdx]! : null;
  const doomed = s.doomedIdx !== null ? s.ring[s.doomedIdx]! : null;

  const rail = (
    <>
      <RailGroup label="ring">
        <RailStat k="alive" v={s.ring.length} />
        <RailStat k="cur" v={cur ?? '—'} tone="accent" />
        <RailStat k="drop" v={doomed ?? '—'} tone={doomed !== null ? 'bad' : undefined} />
      </RailGroup>
      <RailStack
        label="eliminated"
        items={s.eliminated.map(String)}
        highlightEnd="bottom"
        topLabel="first"
      />
      {s.survivor !== null && <RailResult label="survivor" value={s.survivor} tone="good" />}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow values={s.ring} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LastMenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.curIdx !== null ? s.ring[s.curIdx]! : null;
  const doomed = s.doomedIdx !== null ? s.ring[s.doomedIdx]! : null;
  return (
    <VizInspector>
      <VizStatRow k="n (people)" v={s.n} />
      <VizStatRow k="k (count)" v={s.k} />
      <VizStatRow k="alive" v={s.ring.length} />
      <VizStatRow k="cur" v={cur ?? '—'} />
      <VizStatRow k="next (drop)" v={doomed ?? '—'} />
      <VizStatRow k="eliminated" v={s.eliminated.length} />
      <VizStatRow k="survivor" v={s.survivor ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-last-men-standing';
export const title = 'Last men standing';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-last-men-standing');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'lms1', label: 'n=5, k=2', value: { n: 5, k: 2 } },
    { id: 'lms2', label: 'n=7, k=3', value: { n: 7, k: 3 } },
    {
      id: 'lms3',
      label: 'n=3, k=5 (count laps the circle)',
      value: { n: 3, k: 5 },
      hint: 'Expected 1: the count laps the circle — counting 1 2 3 1 2 removes person 2, then counting 3 1 3 1 3 removes person 3. Reducing the k−1 steps modulo the original n (3) instead of the people left gives 3.',
    },
  ] satisfies SampleInput<LastMenInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LastMenState | undefined;
    return s?.survivor != null
      ? { ok: true, label: `survivor ${s.survivor}` }
      : { ok: false, label: 'no survivor' };
  },
};
