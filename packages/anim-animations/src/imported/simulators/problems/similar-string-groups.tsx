import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface SSGInput {
  /**
   * Equal-length strings that are all anagrams of one another; two are "similar"
   * when they differ in 0 or 2 positions (equal, or one swap apart).
   */
  strs: string[];
}

interface SSGState {
  parent: number[];
  size: number[];
  strs: string[];
  /** Union edges drawn so far (string-index pairs). */
  adj: number[][];
  pos: [number, number][];
  /** Pair currently being compared (indices) or null. */
  pair: [number, number] | null;
  /** Differing-position count for the current comparison, or null. */
  diffs: number | null;
  /** Whether the current comparison unioned the pair. */
  united: boolean;
  groups: number;
  done: boolean;
}

/** Count differing positions, short-circuiting once it exceeds 2 (mirrors the Go solution). */
function countDiffs(a: string, b: string): number {
  let diffs = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] !== b[k]) {
      diffs++;
      if (diffs > 2) break;
    }
  }
  return diffs;
}

function record({ strs }: SSGInput): Frame<SSGState>[] {
  const n = strs.length;
  // Layout is presentation only, so it is derived here rather than carried in the input.
  const pos = circleLayout(n);
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const adj: number[][] = Array.from({ length: n }, () => []);
  let groups = n;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x]! = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  const { emit, frames } = createRecorder<SSGState>(() => ({
    parent: parent.slice(),
    size: size.slice(),
    strs: strs,
    adj: adj.map((row) => row.slice()),
    pos: pos,
    groups: groups,
    pair: null,
    diffs: null,
    united: false,
    done: false,
  }));

  emit(
    'INIT',
    `${n} strings`,
    `Each of the ${n} strings starts as its own group: parent[i] = i, groups = ${n}. Two anagrams are similar when they differ in 0 or 2 positions; compare every pair and union the similar ones.`,
    { pair: null, diffs: null, united: false },
  );

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const diffs = countDiffs(strs[i]!, strs[j]!);
      const similar = diffs === 0 || diffs === 2;
      if (!similar) {
        emit(
          'SKIP',
          `"${strs[i]}"≁"${strs[j]}"`,
          `Compare #${i} "${strs[i]}" and #${j} "${strs[j]}": ${diffs > 2 ? 'the scan stops at the third differing position' : `they differ in ${diffs} position${diffs === 1 ? '' : 's'}`}, so one swap cannot match them — no edge, the group count stays ${groups}.`,
          { pair: [i, j], diffs: diffs, united: false },
        );
        continue;
      }
      const likeness =
        diffs === 0
          ? 'they are identical (0 differing positions)'
          : 'they differ in exactly 2 positions';
      const ri = find(i);
      const rj = find(j);
      if (ri === rj) {
        emit(
          'COMPARE',
          `"${strs[i]}"~"${strs[j]}"`,
          `Compare #${i} "${strs[i]}" and #${j} "${strs[j]}": ${likeness}, so they are similar — but they are already in the same group, so the group count stays ${groups}.`,
          { pair: [i, j], diffs: diffs, united: false },
        );
        adj[i]!.push(j);
        adj[j]!.push(i);
        continue;
      }
      // Union by size.
      adj[i]!.push(j);
      adj[j]!.push(i);
      let big = ri;
      let small = rj;
      if (size[big]! < size[small]!) {
        big = rj;
        small = ri;
      }
      parent[small] = big;
      size[big]! += size[small]!;
      groups -= 1;
      emit(
        'UNION',
        `"${strs[i]}"~"${strs[j]}"`,
        `Compare #${i} "${strs[i]}" and #${j} "${strs[j]}": ${likeness}, so they are similar — union their groups. The group count drops to ${groups}.`,
        { pair: [i, j], diffs: diffs, united: true },
      );
    }
  }

  emit(
    'DONE',
    `${groups} groups`,
    `Every pair has been compared. The strings collapse into ${groups} similar ${groups === 1 ? 'group' : 'groups'}.`,
    { pair: null, diffs: null, united: false, done: true },
    'good',
  );

  return frames;
}

function colorOf(parent: number[], node: number): number {
  let r = node;
  while (parent[r] !== r) r = parent[r]!;
  return r % 3;
}

function View({ frame }: PluginViewProps<SSGState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="groups" v={s.groups} tone="accent" />
            {s.pair && s.diffs !== null && <RailStat k="diffs" v={s.diffs} />}
          </RailGroup>
          {s.done && <RailResult label="answer" value={s.groups} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${colorOf(s.parent, node)}`}
        nodeBadge={(node) => ({
          text: `g:${colorOf(s.parent, node)}`,
          tone: s.pair && (s.pair[0] === node || s.pair[1] === node) ? 'accent' : 'muted',
        })}
        label={(node) => s.strs[node]!}
        activeNode={s.pair ? s.pair[0] : null}
        inspectNode={s.pair ? s.pair[1] : null}
        highlightEdge={s.pair}
        nodeRadius={26}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SSGState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="strings" v={s.strs.length} />
      <VizStatRow k="groups" v={s.groups} />
      <VizStatRow
        k="comparing"
        v={s.pair ? `"${s.strs[s.pair[0]]}" ~ "${s.strs[s.pair[1]]}"` : '—'}
      />
      <VizStatRow k="differing positions" v={s.diffs ?? '—'} />
    </VizInspector>
  );
}

const S1: SSGInput = {
  // Canonical example: {tars, rats, arts} and {star} → 2 groups.
  strs: ['tars', 'rats', 'arts', 'star'],
};

const S2: SSGInput = {
  // abcd, abdc, bacd, badc form a square of one-swap links (bacd–badc closes the cycle);
  // the identical cdab pair is the second group → 2. Every string is an anagram of abcd.
  strs: ['abcd', 'abdc', 'bacd', 'badc', 'cdab', 'cdab'],
};

export const manifestId = 'imp-9-similar-string-groups';
export const title = 'Similar String Groups';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'tars', label: 'tars / rats / arts / star', value: S1 },
    {
      id: 'abc',
      label: 'abcd / abdc / bacd / badc / cdab / cdab',
      value: S2,
      hint: 'Returns 2 — abcd, abdc, bacd and badc form a square of one-swap links (abcd and badc differ in all four positions yet share the group), and the two identical cdab strings form the second group.',
    },
  ] satisfies SampleInput<SSGInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SSGState | undefined;
    return { ok: true, label: `${s?.groups ?? 0} groups` };
  },
};
