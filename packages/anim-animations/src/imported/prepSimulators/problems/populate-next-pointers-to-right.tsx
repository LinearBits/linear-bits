import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  vizText,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

// The tree is a level-order array; children of i live at 2i+1 and 2i+2, and a
// null marks an absent slot. The algorithm wires each node's `next` pointer to
// the node immediately to its right on the same level, using O(1) extra space
// by threading down the already-connected level above.
interface PopulateInput {
  tree: (number | null)[];
}

interface PopulateState {
  tree: (number | null)[];
  // next[i]! = index of the node to i's right on its level, or null.
  next: (number | null)[];
  leftmost: number | null; // start of the level currently being wired
  cur: number | null; // node on the parent level we are threading through
  wiredChild: number | null; // child index whose `next` we just set (ring)
  wiredTo: number | null; // where that child's `next` now points
  done: boolean;
}

const L = (i: number) => 2 * i + 1;
const R = (i: number) => 2 * i + 2;

// TreeBoard's default geometry (nodeRadius 18, gapX 46, gapY 62, 7.2px per
// label character): the `next` arrows are drawn on an overlay laid out the same
// way, so each arrow runs between the two circles it links.
const NODE_R = 18;
const GAP_X = 46;
const GAP_Y = 62;
const LABEL_CHAR_PX = 7.2;

function treeLayout(tree: (number | null)[]) {
  const n = tree.length;
  const occupied = new Array<boolean>(n).fill(false);
  for (let i = n - 1; i >= 0; i--) {
    occupied[i] = tree[i] != null || occupied[L(i)] === true || occupied[R(i)] === true;
  }
  const xIndex = new Array<number>(n).fill(-1);
  let counter = 0;
  const inorder = (i: number) => {
    if (i >= n || !occupied[i]) return;
    inorder(L(i));
    xIndex[i] = counter++;
    inorder(R(i));
  };
  inorder(0);
  let labelPx = 0;
  for (const v of tree) {
    if (v != null) labelPx = Math.max(labelPx, Array.from(String(v)).length * LABEL_CHAR_PX);
  }
  const stepX = Math.max(GAP_X, labelPx + 8);
  const pad = Math.max(NODE_R + 8, labelPx / 2 + 6);
  let maxDepth = 0;
  for (let i = 0; i < n; i++) {
    if (tree[i] != null) maxDepth = Math.max(maxDepth, Math.floor(Math.log2(i + 1)));
  }
  return {
    width: (Math.max(1, counter) - 1) * stepX + pad * 2,
    height: (maxDepth + 1) * GAP_Y + pad,
    xy: (i: number): [number, number] => [
      pad + (xIndex[i] ?? 0) * stepX,
      pad + Math.floor(Math.log2(i + 1)) * GAP_Y,
    ],
  };
}

function record({ tree }: PopulateInput): Frame<PopulateState>[] {
  const n = tree.length;
  const next = new Array<number | null>(n).fill(null);
  const present = (i: number) => i >= 0 && i < n && tree[i]! != null;

  const { emit, frames } = createPrepRecorder<PopulateState>(() => ({
    tree,
    next: next.slice(),
    leftmost: null,
    cur: null,
    wiredChild: null,
    wiredTo: null,
    done: false,
  }));

  if (!present(0)) {
    emit(
      'INIT',
      'no root',
      'Populate Next Pointers: wire each node to the node on its immediate right, level by level, reusing the current level\'s next-links instead of a queue. First check that a root exists.',
      {},
    );
    emit(
      'DONE',
      'empty',
      'The tree is empty, so there is nothing to connect: return the null root as it is.',
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${n} slots`,
    'Populate Next Pointers: wire each node to the node on its immediate right, level by level. We reuse the already-built next-links of the current level to reach every parent, so no queue is needed — O(1) space.',
    { leftmost: 0 },
  );

  let leftmost: number | null = 0;
  // Drop to the leftmost node of each level as long as it has a left child —
  // that guarantees a full level below exists to wire (perfect binary tree).
  while (leftmost !== null && present(L(leftmost))) {
    emit(
      'DROP',
      `leftmost=${tree[leftmost]!}`,
      `Stand at the leftmost node of this level (value ${tree[leftmost]!}). Thread rightward across this level using the next-links we built earlier, wiring the children below as we go.`,
      { leftmost, cur: leftmost },
    );

    let cur: number | null = leftmost;
    let nextLeft: number | null = null;

    while (cur !== null) {
      const lc = L(cur);
      const rc = R(cur);
      if (present(lc)) {
        // left.Next = right
        next[lc] = present(rc) ? rc : null;
        emit(
          'WIRE_LR',
          `${tree[lc]!}→${present(rc) ? tree[rc]! : '∅'}`,
          `Both children of node ${tree[cur]!} share a parent, so link them: left child ${tree[lc]!}.next = right child ${present(rc) ? tree[rc]! : '(none)'}.`,
          { leftmost, cur, wiredChild: lc, wiredTo: next[lc]! },
        );

        // right.Next = cur.Next.Left  (only when cur has a next sibling)
        const sib = next[cur]!;
        if (sib !== null && present(rc)) {
          next[rc] = present(L(sib!)) ? L(sib!) : null;
          emit(
            'WIRE_GAP',
            `${tree[rc]!}→${next[rc]! !== null ? tree[next[rc]!] : '∅'}`,
            `Node ${tree[cur]!} has a right neighbour (${tree[sib!]!}) on this level, so bridge the gap: right child ${tree[rc]!}.next = that neighbour's left child ${next[rc]! !== null ? tree[next[rc]!] : '(none)'}.`,
            { leftmost, cur, wiredChild: rc, wiredTo: next[rc]! },
          );
        }

        if (nextLeft === null) nextLeft = lc;
      }
      // Advance across the parent level via its own next-link.
      const step: number | null = next[cur]!;
      if (step !== null) {
        emit(
          'STEP',
          `→${tree[step]!}`,
          `Follow node ${tree[cur]!}'s next-link to its right neighbour ${tree[step]!} and keep wiring the level below.`,
          { leftmost, cur: step },
        );
      }
      cur = step;
    }

    leftmost = nextLeft;
  }

  emit(
    'DONE',
    'connected',
    'Every level is fully threaded: each node now points to the node on its right (or null at the end of a level). Done in O(n) time and O(1) extra space.',
    { leftmost: null, cur: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PopulateState>) {
  const s = frame.state;
  const cells = s.tree.map((v) => (v == null ? null : v));
  // A node is linked once a `next` arrow leaves or enters it.
  const linked = new Set<number>();
  s.next.forEach((t, i) => {
    if (t !== null) linked.add(i).add(t);
  });
  const nodeClass = (i: number) => {
    if (s.tree[i]! == null) return 'team-0';
    if (i === s.cur) return 'team-1';
    if (linked.has(i)) return 'team-2';
    return 'team-0';
  };

  const links: string[] = [];
  for (let i = 0; i < s.tree.length; i++) {
    if (s.tree[i]! != null && s.next[i]! !== null) {
      const t = s.next[i]!;
      links.push(`${s.tree[i]!}→${t !== null ? s.tree[t!]! : '∅'}`);
    }
  }

  const label = (i: number | null) => (i !== null && s.tree[i]! != null ? String(s.tree[i]!) : '—');
  const wired = s.next.filter((v) => v !== null).length;

  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="leftmost" v={label(s.leftmost)} />
        <RailStat k="cur" v={label(s.cur)} tone="accent" />
      </RailGroup>
      <RailStack label="next links" items={links} highlightEnd="bottom" />
      <RailGroup label="progress">
        <RailStat k="wired" v={wired} tone={wired > 0 ? 'good' : undefined} />
      </RailGroup>
      {s.done && (
        <RailResult
          label={s.tree[0] == null ? 'return' : 'status'}
          value={s.tree[0] == null ? 'null' : 'connected'}
          tone="good"
        />
      )}
    </>
  );

  if (s.tree.length === 0 || s.tree[0] == null) {
    return (
      <VizStage rail={rail}>
        <div className={cn(vizText.sm, 'text-ink3')}>
          empty tree · {s.done ? 'nothing to connect, return null' : 'no root to start from'}
        </div>
      </VizStage>
    );
  }

  const layout = treeLayout(s.tree);
  const arrows = [];
  for (let i = 0; i < s.tree.length; i++) {
    const t = s.next[i];
    if (s.tree[i] == null || t == null) continue;
    const [x1, y] = layout.xy(i);
    const [x2] = layout.xy(t);
    const from = x1 + NODE_R + 3;
    const to = x2 - NODE_R - 3;
    const fresh = i === s.wiredChild;
    arrows.push(
      <g key={`next-${i}`} style={{ color: 'var(--accent)', opacity: fresh ? 1 : 0.75 }}>
        <line
          x1={from}
          y1={y}
          x2={to - 6}
          y2={y}
          stroke="currentColor"
          strokeWidth={fresh ? 2.5 : 1.75}
          strokeDasharray={fresh ? undefined : '4 3'}
        />
        <path d={`M ${to} ${y} L ${to - 7} ${y - 4} L ${to - 7} ${y + 4} Z`} fill="currentColor" />
      </g>,
    );
  }

  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.done ? (
          'every level threaded'
        ) : (
          <>
            leftmost = <span className="font-mono text-ink">{label(s.leftmost)}</span>
            {' · '}cur = <span className="font-mono text-ink">{label(s.cur)}</span>
          </>
        )}
        {' · '}next links = <span className="font-mono text-ink">{wired}</span>
      </div>
      <div style={{ position: 'relative', alignSelf: 'center' }}>
        <TreeBoard
          tree={cells}
          nodeClass={nodeClass}
          activeNode={s.cur}
          highlightChild={s.wiredChild}
        />
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          }}
        >
          {arrows}
        </svg>
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = cur · ringed = linked · arrow = next
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PopulateState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const wired = s.next.filter((v) => v !== null).length;
  const label = (i: number | null) => (i !== null && s.tree[i]! != null ? String(s.tree[i]!) : '—');
  return (
    <VizInspector>
      <VizStatRow k="leftmost" v={label(s.leftmost)} />
      <VizStatRow k="cur" v={label(s.cur)} />
      <VizStatRow
        k="wired"
        v={s.wiredChild !== null ? `${label(s.wiredChild)} → ${label(s.wiredTo)}` : '—'}
      />
      <VizStatRow k="next-links set" v={wired} />
      <VizStatRow k="status" v={s.done ? 'connected' : 'threading'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-populate-next-pointers-to-right';
export const title = 'Populate next pointers to right';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-populate-next-pointers-to-right');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pn7', label: 'perfect tree [1..7]', value: { tree: [1, 2, 3, 4, 5, 6, 7] } },
    { id: 'pn3', label: 'root + 2 leaves', value: { tree: [1, 2, 3] } },
    {
      id: 'pn0',
      label: 'empty tree',
      value: { tree: [] },
      hint: 'Answer null: an empty tree has no nodes to connect, so return the null root unchanged — without touching root.left first.',
    },
  ] satisfies SampleInput<PopulateInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PopulateState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    const wired = s.next.filter((v) => v !== null).length;
    if (s.done && s.tree[0] == null) return { ok: true, label: 'null (empty tree)' };
    return {
      ok: s.done,
      label: s.done ? `${wired} next-link${wired === 1 ? '' : 's'} set` : 'incomplete',
    };
  },
};
