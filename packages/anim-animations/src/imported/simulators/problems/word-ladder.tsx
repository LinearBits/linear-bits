import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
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

interface WLInput {
  beginWord: string;
  endWord: string;
  wordList: string[];
}

interface WLState {
  adj: number[][];
  pos: [number, number][];
  labels: string[];
  color: number[]; // 0 unvisited, 2 queued, 1 visited
  active: number | null;
  queue: number[];
  dist: number[]; // ladder length recorded when a word is enqueued (begin = 1)
  answer: number;
  done: boolean;
}

/** True when the two equal-length words differ at exactly one position. */
function oneOff(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff === 1;
}

function record({ beginWord, endWord, wordList }: WLInput): Frame<WLState>[] {
  // One board node per distinct word; the start word is node 0 even when it is also listed.
  const labels = [beginWord];
  for (const word of wordList) if (!labels.includes(word)) labels.push(word);
  const n = labels.length;
  const pos = circleLayout(n);
  const indexOf = new Map(labels.map((word, index) => [word, index] as const));

  // The board draws the implicit graph; the search itself never reads these edges.
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (oneOff(labels[i]!, labels[j]!)) {
        adj[i]!.push(j);
        adj[j]!.push(i);
      }
    }
  }

  // The word set doubles as the visited stamp: a word leaves it the moment it is queued.
  const wordSet = new Set(wordList);
  const color = new Array<number>(n).fill(0);
  const dist = new Array<number>(n).fill(0);
  const queue: number[] = [];
  let answer = 0;

  const { emit, frames } = createRecorder<WLState>(() => ({
    adj,
    pos,
    labels,
    color: color.slice(),
    active: null,
    queue: queue.slice(),
    dist: dist.slice(),
    answer,
    done: false,
  }));

  if (!wordSet.has(endWord)) {
    emit(
      'INIT',
      'check end word',
      `Put the word list in a set and check the end word first: "${endWord}" is not in the list, and every word after "${beginWord}" must come from the list.`,
      { active: null },
    );
    emit(
      'DONE',
      'no ladder',
      `No ladder can end on "${endWord}", so the answer is 0 before any search starts.`,
      { active: null, answer, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    'implicit graph',
    `Put the ${wordList.length} listed words in a set; "${endWord}" is in it, so a ladder may exist. The code never builds the board's edges: it tries a–z at each position and keeps strings still in the set.`,
    { active: null },
  );

  color[0] = 2;
  dist[0] = 1;
  queue.push(0);
  emit(
    'SEED',
    `queue ["${beginWord}"]`,
    `Seed the queue with "${beginWord}" at ladder length 1.`,
    { active: 0 },
  );

  let resolved = false;
  while (queue.length > 0 && !resolved) {
    const v = queue.shift() as number;
    color[v] = 1;
    const word = labels[v]!;
    if (word === endWord) {
      answer = dist[v]!;
      emit(
        'FOUND',
        `reached "${endWord}"`,
        `Dequeue "${word}" (ladder length ${answer}): it is the end word, so the shortest ladder has ${answer} words.`,
        { active: v, answer },
        'good',
      );
      resolved = true;
      break;
    }
    emit(
      'VISIT',
      `visit "${word}"`,
      `Dequeue "${word}" (ladder length ${dist[v]}) and try a–z at ${word.length === 1 ? 'its only position' : `each of its ${word.length} positions`}.`,
      { active: v },
    );

    for (let p = 0; p < word.length; p++) {
      for (let code = 97; code <= 122; code++) {
        const letter = String.fromCharCode(code);
        if (letter === word[p]) continue;
        const candidate = word.slice(0, p) + letter + word.slice(p + 1);
        if (!wordSet.has(candidate)) continue;
        wordSet.delete(candidate);
        const nb = indexOf.get(candidate)!;
        const revisit = color[nb] !== 0;
        color[nb] = 2;
        dist[nb] = dist[v]! + 1;
        queue.push(nb);
        emit(
          'ENQUEUE',
          `enqueue "${candidate}"`,
          revisit
            ? `"${candidate}" is one letter from "${word}" and still in the set, because the start word was never removed — it is queued again at length ${dist[nb]}, which is harmless: its neighbors are already gone.`
            : `"${candidate}" is one letter from "${word}" and still in the word set — remove it from the set and enqueue it at ladder length ${dist[nb]}.`,
          { active: v },
        );
      }
    }
  }

  if (resolved) {
    emit(
      'DONE',
      `ladder ${answer}`,
      `Shortest transformation ladder from "${beginWord}" to "${endWord}" has ${answer} words.`,
      { active: indexOf.get(endWord) ?? null, answer, done: true },
      'good',
    );
  } else {
    answer = 0;
    emit(
      'DONE',
      'no ladder',
      `Queue drained without reaching "${endWord}" — no transformation ladder exists, so the answer is 0.`,
      { active: null, answer, done: true },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<WLState>) {
  const s = frame.state;
  const ladderLen = s.active !== null && s.dist[s.active] ? s.dist[s.active] : s.answer || 0;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="word" v={s.active !== null ? s.labels[s.active] : '—'} tone="accent" />
        <RailStat k="len" v={ladderLen || '—'} />
      </RailGroup>
      <RailStack
        label="queue"
        items={s.queue.map((n) => s.labels[n] ?? '')}
        topLabel="front"
        highlightEnd="bottom"
      />
      {s.done && (
        <RailResult label="answer" value={s.answer || 0} tone={s.answer > 0 ? 'good' : 'bad'} />
      )}
    </>
  );
  return (
    <VizStage rail={rail} railWidth={96}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          const d = s.dist[node];
          if (d === undefined || d <= 0) return null;
          return { text: `step ${d}`, tone: s.color[node] === 1 ? 'good' : 'accent' };
        }}
        label={(n) => s.labels[n]!}
        activeNode={s.active}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<WLState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow
        k="queue"
        v={s.queue.length ? `[${s.queue.map((n) => s.labels[n]).join(', ')}]` : '∅'}
      />
      <VizStatRow k="ladder length" v={s.answer || (s.active !== null ? s.dist[s.active] : 0)} />
    </VizInspector>
  );
}

const HIT_COG: WLInput = {
  beginWord: 'hit',
  endWord: 'cog',
  wordList: ['hot', 'dot', 'dog', 'lot', 'log', 'cog'],
};

// Same words without cog: the end word is not in the list.
const NO_COG: WLInput = {
  beginWord: 'hit',
  endWord: 'cog',
  wordList: ['hot', 'dot', 'dog', 'lot', 'log'],
};

// One direct change beats a → b → c; the start word is also listed.
const A_TO_C: WLInput = {
  beginWord: 'a',
  endWord: 'c',
  wordList: ['a', 'b', 'c'],
};

export const manifestId = 'imp-10-word-ladder';
export const title = 'Word Ladder';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'hit-cog', label: 'hit → cog', value: HIT_COG },
    {
      id: 'no-cog',
      label: 'hit → cog, cog not listed',
      value: NO_COG,
      hint: 'Returns 0 — every word after hit must come from the list, and cog is not in it, so no ladder can end there.',
    },
    {
      id: 'a-to-c',
      label: 'a → c',
      value: A_TO_C,
      hint: 'Returns 2 — a changes straight to c; a search that follows a → b first and stops at the first ladder it finds reports 3.',
    },
  ] satisfies SampleInput<WLInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WLState | undefined;
    return { ok: true, label: `ladder ${s ? s.answer : 0}` };
  },
};
