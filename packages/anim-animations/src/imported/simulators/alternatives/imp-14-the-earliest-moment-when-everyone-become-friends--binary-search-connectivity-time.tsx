import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';
import { colorOf, type EMInput, type Log } from '../problems/earliest-moment-friends';

interface SearchState {
  ordered: Log[];
  pos: [number, number][];
  /** DSU of the latest connectedBy call (fresh every call). */
  parent: number[];
  /** Edges of the prefix the latest call replayed. */
  adj: number[][];
  /** Prefix end of the latest connectedBy call, or null before the first call. */
  last: number | null;
  groups: number | null;
  connected: boolean | null;
  left: number | null;
  right: number | null;
  middle: number | null;
  checks: number;
  /** Union attempts summed over every call — the price of rebuilding each time. */
  unions: number;
  answer: number | null;
  done: boolean;
}

function record({ n, logs, pos }: EMInput): Frame<SearchState>[] {
  const layout = pos ?? circleLayout(n);
  const ordered = logs.slice().sort((a, b) => a[0] - b[0]);
  let parent = Array.from({ length: n }, (_, i) => i);
  let adj: number[][] = Array.from({ length: n }, () => []);
  let last: number | null = null;
  let groups: number | null = null;
  let connected: boolean | null = null;
  let left: number | null = null;
  let right: number | null = null;
  let middle: number | null = null;
  let checks = 0;
  let unions = 0;
  let answer: number | null = null;

  const { emit, frames } = createRecorder<SearchState>(() => ({
    ordered,
    pos: layout,
    parent: parent.slice(),
    adj: adj.map((row) => row.slice()),
    last,
    groups,
    connected,
    left,
    right,
    middle,
    checks,
    unions,
    answer,
    done: false,
  }));

  /** connectedBy(last): a fresh union-find over logs 0..last, exactly like the Go closure. */
  const connectedBy = (end: number) => {
    const p = Array.from({ length: n }, (_, i) => i);
    const size = new Array<number>(n).fill(1);
    const edges: number[][] = Array.from({ length: n }, () => []);
    let count = n;
    let merged = 0;
    const find = (member: number): number => {
      if (p[member] !== member) p[member] = find(p[member]!);
      return p[member]!;
    };
    for (let index = 0; index <= end; index++) {
      const [, x, y] = ordered[index]!;
      edges[x]!.push(y);
      edges[y]!.push(x);
      unions += 1;
      let a = find(x);
      let b = find(y);
      if (a === b) continue;
      if (size[a]! < size[b]!) [a, b] = [b, a];
      p[b] = a;
      size[a]! += size[b]!;
      count -= 1;
      merged += 1;
    }
    checks += 1;
    parent = p;
    adj = edges;
    last = end;
    groups = count;
    connected = count === 1;
    return { ok: count === 1, merged, skipped: end + 1 - merged };
  };

  const describe = (end: number, merged: number, skipped: number) =>
    `connectedBy(${end}) rebuilds the forest from scratch and replays logs 0..${end}: ${merged} merge${merged === 1 ? '' : 's'}${skipped > 0 ? `, ${skipped} already joined` : ''}, ${groups} group${groups === 1 ? '' : 's'} left`;

  emit(
    'INIT',
    `${n} people · ${ordered.length} logs`,
    `Copy the ${ordered.length} logs and sort them by time. Rather than one union pass, binary-search the shortest sorted prefix whose union-find connects all ${n} people.`,
  );

  const full = connectedBy(ordered.length - 1);
  if (!full.ok) {
    emit(
      'FULL',
      `all logs: ${groups} groups`,
      `${describe(ordered.length - 1, full.merged, full.skipped)}. Even every log leaves people apart, so no moment works.`,
      {},
      'bad',
    );
    answer = -1;
    emit(
      'DONE',
      'earliest = -1',
      `The full check failed, so return -1 without searching: the group never fully connects.`,
      { done: true },
      'bad',
    );
    return frames;
  }
  emit(
    'FULL',
    'all logs: connected',
    `${describe(ordered.length - 1, full.merged, full.skipped)}. All logs connect everyone, so an earliest moment exists.`,
  );

  left = 0;
  right = ordered.length - 1;
  emit(
    'RANGE',
    `left 0 · right ${right}`,
    `The answer is some log index in [0, ${right}]. Search it with left = 0 and right = ${right}.`,
  );

  while (left < right) {
    middle = left + Math.floor((right - left) / 2);
    emit(
      'MID',
      `middle = ${middle}`,
      `left = ${left}, right = ${right}, so middle = ${middle}: does the prefix up to log ${middle} (t=${ordered[middle]![0]}) connect everyone?`,
    );
    const probe = connectedBy(middle);
    emit(
      'CHECK',
      `check ${middle}: ${probe.ok ? 'yes' : 'no'}`,
      `${describe(middle, probe.merged, probe.skipped)}, so it returns ${probe.ok}.`,
      {},
      probe.ok ? 'good' : 'bad',
    );
    if (probe.ok) {
      right = middle;
      emit(
        'RIGHT',
        `right = ${middle}`,
        `Connected by t=${ordered[middle]![0]}, so the answer is at index ${middle} or earlier: right = ${middle}.`,
      );
    } else {
      left = middle + 1;
      emit(
        'LEFT',
        `left = ${left}`,
        `Not connected by t=${ordered[middle]![0]}, so the answer comes later: left = ${left}.`,
      );
    }
  }

  middle = null;
  answer = ordered[left]![0];
  emit(
    'DONE',
    `earliest = ${answer}`,
    `left = right = ${left}: the earliest moment everyone is connected is ordered[${left}] at t=${answer}, found with ${checks} fresh checks (${unions} union attempts).`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SearchState>) {
  const s = frame.state;
  const probe = s.middle ?? s.last;
  const pair =
    probe !== null ? ([s.ordered[probe]![1], s.ordered[probe]![2]] as [number, number]) : null;
  const logItems = s.ordered
    .map((log, index) => {
      const inPrefix = s.last !== null && index <= s.last;
      const tone =
        s.done && index === s.left
          ? ('good' as const)
          : index === s.middle
            ? ('accent' as const)
            : s.left !== null && s.right !== null && (index < s.left || index > s.right)
              ? undefined
              : inPrefix
                ? ('good' as const)
                : undefined;
      const mark = s.left === index ? 'L ' : s.right === index ? 'R ' : '';
      return {
        label: `${mark}${index}: t=${log[0]} ${log[1]}~${log[2]}`,
        ...(tone ? { tone } : {}),
      };
    })
    .reverse();
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="search">
            <RailStat k="left" v={s.left ?? '—'} />
            <RailStat k="right" v={s.right ?? '—'} />
            <RailStat k="middle" v={s.middle ?? '—'} tone="accent" />
            <RailStat
              k="groups"
              v={s.groups ?? '—'}
              tone={s.connected === null ? undefined : s.connected ? 'good' : 'bad'}
            />
          </RailGroup>
          <RailGroup label="work">
            <RailStat k="checks" v={s.checks} />
            <RailStat k="unions" v={s.unions} />
          </RailGroup>
          <RailStack label="sorted logs" items={logItems} highlightEnd="none" />
          {s.answer !== null && (
            <RailResult label="earliest" value={s.answer} tone={s.answer === -1 ? 'bad' : 'good'} />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${colorOf(s.parent, node)}`}
        nodeBadge={(node) => ({
          text: `c:${colorOf(s.parent, node)}`,
          tone: pair && (pair[0] === node || pair[1] === node) ? 'accent' : 'muted',
        })}
        activeNode={pair ? pair[0] : null}
        inspectNode={pair ? pair[1] : null}
        highlightEdge={s.middle === null ? null : pair}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SearchState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="left / right" v={s.left === null ? '—' : `${s.left} / ${s.right}`} />
      <VizStatRow k="middle" v={s.middle ?? '—'} />
      <VizStatRow
        k="last check"
        v={s.last === null ? '—' : `logs 0..${s.last} → ${s.groups} groups`}
      />
      <VizStatRow k="checks / unions" v={`${s.checks} / ${s.unions}`} />
      <VizStatRow k="earliest moment" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-14-the-earliest-moment-when-everyone-become-friends';
export const approachId = 'binary-search-connectivity-time';

export const simulator: AlternativeSimulator = {
  time: 'O(L log L + (L + N)·log L·α(N))',
  space: 'O(L + N)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SearchState | undefined;
    const ans = s?.answer ?? -1;
    return { ok: ans !== -1, label: `earliest = ${ans}` };
  },
};
