import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { NaryTreeBoard } from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, badCases } from './cases';
import { quiz, codePieces, goSolution } from './practice';
import { GraphInspector, GraphStatRow as InspectorRow } from '@linear-anim/runtime';
import { VizStage, RailGroup, RailStat, RailResult } from '@linear-anim/runtime';

export interface TrieInput {
  insert: string[];
  search: string;
}

interface TrieNode {
  label: string;
  children: number[];
  isEnd: boolean;
}

export interface TrieState {
  nodes: TrieNode[];
  active: number | null;
  highlight: number | null;
  phase: 'insert' | 'search';
  word: string;
  pathOk: boolean;
  result: string;
}

function record({ insert, search }: TrieInput): Frame<TrieState>[] {
  const frames: Frame<TrieState>[] = [];
  const nodes: TrieNode[] = [{ label: '•', children: [], isEnd: false }];
  // Parallel char->child index map per node; not part of state.
  const childMap: Record<string, number>[] = [{}];

  const snapshot = (): TrieNode[] =>
    nodes.map((nd) => ({ label: nd.label, children: nd.children.slice(), isEnd: nd.isEnd }));

  const emit = (
    type: string,
    note: string,
    caption: string,
    active: number | null,
    highlight: number | null,
    phase: 'insert' | 'search',
    word: string,
    pathOk: boolean,
    result: string,
    tone?: 'good',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: { nodes: snapshot(), active, highlight, phase, word, pathOk, result },
    });

  emit(
    'INIT',
    'root',
    'Start with an empty trie holding only the root node.',
    0,
    null,
    'insert',
    '',
    true,
    '',
  );

  for (const word of insert) {
    let cur = 0;
    // Code points, not UTF-16 halves: an emoji is one letter with one node.
    const letters = Array.from(word);
    const prefix = (end: number) => letters.slice(0, end).join('');
    for (let k = 0; k < letters.length; k++) {
      const ch = letters[k]!;
      const existing = childMap[cur]![ch];
      if (existing !== undefined) {
        cur = existing;
        emit(
          'DOWN',
          ch,
          `Inserting "${word}": child '${ch}' already exists (shared prefix "${prefix(k + 1)}"), so descend into it.`,
          cur,
          cur,
          'insert',
          word,
          true,
          '',
        );
      } else {
        const next = nodes.length;
        nodes.push({ label: ch, children: [], isEnd: false });
        childMap.push({});
        nodes[cur]!.children.push(next);
        childMap[cur]![ch] = next;
        cur = next;
        emit(
          'ADD',
          ch,
          `Inserting "${word}": no child '${ch}' under ${k === 0 ? 'the root' : `"${prefix(k)}"`}, so create a new node for it.`,
          cur,
          cur,
          'insert',
          word,
          true,
          '',
        );
      }
    }
    nodes[cur]!.isEnd = true;
    emit(
      'MARK',
      word,
      `Mark the node for "${word}" as end-of-word.`,
      cur,
      null,
      'insert',
      word,
      true,
      '',
    );
  }

  let cur = 0;
  let ok = true;
  const searchLetters = Array.from(search);
  for (let k = 0; k < searchLetters.length; k++) {
    const ch = searchLetters[k]!;
    const next = childMap[cur]![ch];
    if (next === undefined) {
      ok = false;
      emit(
        'MISS',
        ch,
        `Searching "${search}": no child '${ch}' from here, so the word is absent.`,
        cur,
        null,
        'search',
        search,
        false,
        '',
      );
      break;
    }
    cur = next;
    emit(
      'MATCH',
      ch,
      `Searching "${search}": child '${ch}' found, so descend into it — matched "${searchLetters.slice(0, k + 1).join('')}" so far.`,
      cur,
      cur,
      'search',
      search,
      true,
      '',
    );
  }

  if (ok && nodes[cur]!.isEnd) {
    emit(
      'FOUND',
      search,
      `Reached an end-of-word node — "${search}" is in the trie.`,
      cur,
      null,
      'search',
      search,
      true,
      'found',
      'good',
    );
  } else {
    const why = ok ? 'the path exists but is not marked end-of-word' : 'the path is missing';
    emit(
      'ABSENT',
      search,
      `"${search}" is not in the trie (${why}).`,
      ok ? cur : null,
      null,
      'search',
      search,
      false,
      'absent',
      'good',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<TrieState>) {
  const s = frame.state;
  const done = s.result !== '';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="phase" v={s.phase} />
            <RailStat k="word" v={s.word ? `"${s.word}"` : '∅'} tone="accent" />
            <RailStat k="nodes" v={s.nodes.length} />
          </RailGroup>
          {done && <RailResult label="result" value={s.result} tone={s.pathOk ? 'good' : 'bad'} />}
        </>
      }
    >
      <NaryTreeBoard
        nodes={s.nodes}
        nodeClass={(i) => (i === s.active ? 'team-1' : s.nodes[i]!.isEnd ? 'team-2' : 'team-0')}
        activeNode={s.active}
        highlightNode={s.highlight}
      />
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<TrieState>) {
  return (
    <GraphInspector
      frame={frame}
      selectedNode={selectedNode}
      rows={(s) => (
        <>
          <InspectorRow k="phase" v={s.phase} />
          <InspectorRow k="word" v={s.word ? `"${s.word}"` : '∅'} />
          <InspectorRow k="nodes" v={s.nodes.length} />
          <InspectorRow k="result" v={s.result || '—'} />
        </>
      )}
    />
  );
}

const inputs: SampleInput<TrieInput>[] = [
  {
    id: 'cat-car',
    label: 'Insert cat/car/can/dog · search car',
    value: { insert: ['cat', 'car', 'can', 'dog'], search: 'car' },
  },
  {
    id: 'to-ten',
    label: 'Insert to/tea/ten/i/in · search ten',
    value: { insert: ['to', 'tea', 'ten', 'i', 'in'], search: 'ten' },
  },
  {
    id: 'prefix-only',
    label: 'Insert apple/apply/ape · search app',
    value: { insert: ['apple', 'apply', 'ape'], search: 'app' },
    hint: 'Expected false: the walk a → p → p survives, but no inserted word ends on that node, so "app" is only a prefix.',
  },
  {
    id: 'falls-off',
    label: 'Insert car/care · search cart',
    value: { insert: ['car', 'care'], search: 'cart' },
    hint: 'Expected false: after c → a → r the only child is e, so the walk finds no t child and stops.',
  },
];

const verdict = (frames: Frame<TrieState>[]) => {
  const result = frames[frames.length - 1]?.state.result;
  return {
    ok: true,
    label: result === 'found' ? 'true' : result === 'absent' ? 'false' : 'trie built',
  };
};

const casesIntro =
  'A trie stores words by their characters: each edge is one character and common prefixes share nodes. Search walks one child per character; the end-of-word flag is what separates a stored word from a mere prefix.';

const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  simulateSide: true,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro: casesIntro, badLabel: 'prefix traps' },
    simulateQuestion: 'Which trie edge or node is visited next?',
  },
});

export const triePlugin = definePlugin<TrieInput, TrieState>({
  meta: {
    id: 'trie',
    title: 'Implement Trie (Prefix Tree)',
    difficulty: 'Medium',
    tags: ['tree', 'trie', 'string'],
    summary:
      'Insert several words into a prefix tree, then report whether a query word was inserted as a whole word — walking and creating child nodes per character.',
    timeComplexity: 'O(L) per operation',
    spaceComplexity: 'O(total inserted characters)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [{ key: 'search', label: 'Search word', type: 'string' }],
});
