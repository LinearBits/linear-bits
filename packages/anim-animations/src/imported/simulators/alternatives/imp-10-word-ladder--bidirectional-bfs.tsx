import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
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
import type { AlternativeSimulator } from '../types';

interface WLInput {
  beginWord: string;
  endWord: string;
  wordList: string[];
}

type Side = 0 | 1 | 2; // 0 untouched, 1 reached from the begin word, 2 reached from the end word

interface BiState {
  adj: number[][];
  pos: [number, number][];
  labels: string[];
  side: Side[];
  /** Ladder depth from the side that reached the word (its seed = 1). */
  depth: number[];
  /** Words in the set being expanded and in the opposite set (board indexes). */
  front: number[];
  back: number[];
  /** True while `front` holds the words grown from the begin word. */
  frontIsBegin: boolean;
  /** Words collected for the next front. */
  next: number[];
  active: number | null;
  /** Candidate that hit the other frontier. */
  meet: number | null;
  steps: number;
  /** Words expanded so far — the work bidirectional search saves. */
  expanded: number;
  answer: number;
  done: boolean;
}

function oneOff(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff === 1;
}

const q = (word: string) => `"${word}"`;
const list = (words: string[]) => `{${words.join(', ')}}`;

function record({ beginWord, endWord, wordList }: WLInput): Frame<BiState>[] {
  const labels = [beginWord];
  for (const word of wordList) if (!labels.includes(word)) labels.push(word);
  const n = labels.length;
  const pos = circleLayout(n);
  const indexOf = new Map(labels.map((word, index) => [word, index] as const));
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (oneOff(labels[i]!, labels[j]!)) {
        adj[i]!.push(j);
        adj[j]!.push(i);
      }
    }
  }

  const side = new Array<Side>(n).fill(0);
  const depth = new Array<number>(n).fill(0);
  let front: string[] = [];
  let back: string[] = [];
  let next: string[] = [];
  let frontIsBegin = true;
  let active: number | null = null;
  let meet: number | null = null;
  let steps = 0;
  let expanded = 0;
  let answer = 0;
  const ids = (words: string[]) => words.map((word) => indexOf.get(word)!);

  const { emit, frames } = createRecorder<BiState>(() => ({
    adj,
    pos,
    labels,
    side: side.slice(),
    depth: depth.slice(),
    front: ids(front),
    back: ids(back),
    frontIsBegin,
    next: ids(next),
    active,
    meet,
    steps,
    expanded,
    answer,
    done: false,
  }));

  const words = new Set(wordList);
  if (!words.has(endWord)) {
    emit(
      'INIT',
      'check end word',
      `Put the ${wordList.length} listed words in a set and check the end word: ${q(endWord)} is not in it.`,
      {},
    );
    emit(
      'DONE',
      'no ladder',
      `Every word after ${q(beginWord)} must come from the list, so no ladder can end on ${q(endWord)}: return 0 before any search.`,
      { done: true },
      'good',
    );
    return frames;
  }
  emit(
    'INIT',
    'word set',
    `Put the ${wordList.length} listed words in a set; ${q(endWord)} is in it, so search from both ends at once and stop when the two frontiers touch.`,
    {},
  );
  if (beginWord === endWord) {
    answer = 1;
    emit(
      'SAME',
      'ladder 1',
      `The begin word already equals the end word, so the ladder is that one word: return 1.`,
      { done: true },
      'good',
    );
    return frames;
  }

  front = [beginWord];
  back = [endWord];
  words.delete(beginWord);
  words.delete(endWord);
  steps = 1;
  side[indexOf.get(beginWord)!] = 1;
  depth[indexOf.get(beginWord)!] = 1;
  side[indexOf.get(endWord)!] = 2;
  depth[indexOf.get(endWord)!] = 1;
  emit(
    'SEED',
    'front + back',
    `front = {${beginWord}}, back = {${endWord}}. Remove both from the word set so neither side re-adds them; steps = 1 counts the words on a ladder so far.`,
    {},
  );

  while (front.length > 0 && back.length > 0) {
    if (front.length > back.length) {
      [front, back] = [back, front];
      frontIsBegin = !frontIsBegin;
      emit(
        'SWAP',
        'swap sides',
        `front has ${back.length} words but back has only ${front.length}, so swap them: always expand the smaller frontier, which keeps each level's work small.`,
        {},
      );
    }
    next = [];
    active = null;
    emit(
      'LEVEL',
      `expand ${front.length}`,
      `steps = ${steps}. Expand front ${list(front)} (grown from the ${frontIsBegin ? 'begin' : 'end'} word) toward back ${list(back)}; new words collect in next.`,
      {},
    );
    const currentSide: Side = frontIsBegin ? 1 : 2;
    for (const word of front) {
      active = indexOf.get(word)!;
      expanded++;
      emit(
        'EXPAND',
        `try ${q(word)}`,
        `Try a–z at ${word.length === 1 ? 'the only position' : `each of the ${word.length} positions`} of ${q(word)}: a candidate in back closes the ladder; one still in the word set joins next.`,
        {},
      );
      const letters = word.split('');
      for (let index = 0; index < letters.length; index++) {
        const original = letters[index]!;
        for (let code = 97; code <= 122; code++) {
          const letter = String.fromCharCode(code);
          if (letter === original) continue;
          letters[index] = letter;
          const candidate = letters.join('');
          if (back.includes(candidate)) {
            meet = indexOf.get(candidate)!;
            answer = steps + 1;
            emit(
              'FOUND',
              `ladder ${answer}`,
              `${q(candidate)} is one letter from ${q(word)} and already in back, so the frontiers touch: return steps + 1 = ${answer} words, after expanding only ${expanded} ${expanded === 1 ? 'word' : 'words'}.`,
              { done: true },
              'good',
            );
            return frames;
          }
          if (words.has(candidate)) {
            words.delete(candidate);
            next.push(candidate);
            const id = indexOf.get(candidate)!;
            side[id] = currentSide;
            depth[id] = depth[active]! + 1;
            emit(
              'ADD',
              `next += ${q(candidate)}`,
              `${q(candidate)} is one letter from ${q(word)}, not in back, but still in the word set: remove it from the set and add it to next.`,
              {},
            );
          }
        }
        letters[index] = original;
      }
    }
    front = next;
    next = [];
    steps++;
    active = null;
    emit(
      'ADVANCE',
      `steps = ${steps}`,
      front.length > 0
        ? `Level done: front = next = ${list(front)} and steps = ${steps}.`
        : `Level done but next is empty: this side has no new words, so front becomes empty and steps = ${steps}.`,
      {},
    );
  }

  active = null;
  answer = 0;
  emit(
    'DONE',
    'no ladder',
    `A frontier ran dry before the two sides met, so no ladder joins ${q(beginWord)} to ${q(endWord)}: return 0.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BiState>) {
  const s = frame.state;
  const front = new Set(s.front);
  const next = new Set(s.next);
  const beginSet = s.frontIsBegin ? s.front : s.back;
  const endSet = s.frontIsBegin ? s.back : s.front;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="word" v={s.active !== null ? s.labels[s.active] : '—'} tone="accent" />
        <RailStat k="steps" v={s.steps || '—'} />
        <RailStat k="expanded" v={s.expanded} />
      </RailGroup>
      <RailStack
        label="from begin"
        items={beginSet.map((node) => s.labels[node] ?? '')}
        highlightEnd={s.frontIsBegin ? 'bottom' : 'none'}
      />
      <RailStack
        label="from end"
        items={endSet.map((node) => s.labels[node] ?? '')}
        highlightEnd={s.frontIsBegin ? 'none' : 'bottom'}
      />
      {s.next.length > 0 && (
        <RailStack label="next" items={s.next.map((node) => s.labels[node] ?? '')} />
      )}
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
        nodeClass={(node) => `team-${s.side[node]}`}
        nodeBadge={(node) => {
          const d = s.depth[node];
          if (d === undefined || d <= 0) return null;
          const tag = s.side[node] === 2 ? 'end' : 'step';
          const tone =
            node === s.meet
              ? 'good'
              : next.has(node)
                ? 'warn'
                : front.has(node)
                  ? 'accent'
                  : 'muted';
          return { text: `${tag} ${d}`, tone };
        }}
        label={(node) => s.labels[node]!}
        activeNode={s.active}
        inspectNode={s.meet}
        highlightEdge={s.active !== null && s.meet !== null ? [s.active, s.meet] : null}
        edgeTone="good"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BiState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const names = (nodes: number[]) =>
    nodes.length ? `{${nodes.map((v) => s.labels[v]).join(', ')}}` : '∅';
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow k="front" v={names(s.front)} />
      <VizStatRow k="back" v={names(s.back)} />
      <VizStatRow k="next" v={names(s.next)} />
      <VizStatRow k="steps" v={s.steps} />
      <VizStatRow k="answer" v={s.done ? s.answer : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-10-word-ladder';
export const approachId = 'bidirectional-bfs';

export const simulator: AlternativeSimulator = {
  time: 'O(26·N·L²) worst case',
  space: 'O(N·L)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BiState | undefined;
    return { ok: true, label: `ladder ${s ? s.answer : 0}` };
  },
};
