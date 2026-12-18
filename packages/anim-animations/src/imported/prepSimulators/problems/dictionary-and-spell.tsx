import practiceQuiz from '@linearbits/course-design/problem-quizzes/dictionary-and-spell' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type DictOp =
  | { kind: 'add'; word: string }
  | { kind: 'search'; word: string }
  | { kind: 'suggest'; prefix: string; limit: number };

interface DictInput {
  words: string[];
  ops: DictOp[];
}

interface DictState {
  words: string[];
  op: string;
  result: string;
  found: boolean | null;
  suggestions: string[];
  /** Every search/suggest return value so far, in call order — the transcript's output. */
  outputs: (boolean | string[])[];
  done: boolean;
}

interface TrieNode {
  children: Record<string, TrieNode>;
  word: boolean;
}

function addWord(root: TrieNode, w: string): void {
  let node = root;
  for (const ch of w) {
    if (!node.children[ch]!) node.children[ch]! = { children: {}, word: false };
    node = node.children[ch]!;
  }
  node.word = true;
}

function buildTrie(words: string[]): TrieNode {
  const root: TrieNode = { children: {}, word: false };
  for (const w of words) addWord(root, w);
  return root;
}

function formatOutputs(values: readonly (boolean | string[])[]): string {
  return `[${values
    .map((value) =>
      Array.isArray(value)
        ? `[${value.map((word) => JSON.stringify(word)).join(', ')}]`
        : String(value),
    )
    .join(', ')}]`;
}

function search(root: TrieNode, word: string): boolean {
  let node = root;
  for (const ch of word) {
    if (!node.children[ch]!) return false;
    node = node.children[ch]!;
  }
  return node.word;
}

function suggest(root: TrieNode, prefix: string, limit: number): string[] {
  let node = root;
  for (const ch of prefix) {
    if (!node.children[ch]!) return [];
    node = node.children[ch]!;
  }
  const out: string[] = [];
  const dfs = (n: TrieNode, path: string) => {
    if (out.length >= limit) return;
    if (n.word) out.push(path);
    for (const ch of Object.keys(n.children).sort()) dfs(n.children[ch]!, path + ch);
  };
  dfs(node, prefix);
  return out;
}

function record({ words, ops }: DictInput): Frame<DictState>[] {
  const root = buildTrie(words);
  const stored = [...new Set(words)];
  const outputs: (boolean | string[])[] = [];

  const { emit, frames } = createPrepRecorder<DictState>(() => ({
    words: [...stored],
    op: '',
    result: '',
    found: null,
    suggestions: [],
    outputs: outputs.map((value) => (Array.isArray(value) ? [...value] : value)),
    done: false,
  }));

  emit(
    'INIT',
    `${words.length} words`,
    'A word ends only where its end flag is set. Suggestions walk from the prefix in letter order and stop at the limit.',
    {},
  );

  for (const o of ops) {
    if (o.kind === 'add') {
      const fresh = !search(root, o.word);
      addWord(root, o.word);
      if (fresh) stored.push(o.word);
      emit(
        'ADD',
        o.word,
        `addWord("${o.word}"): ${fresh ? 'walk its letters, creating missing nodes, and flag the last node as a word end' : 'already stored, so the flag is already set and nothing changes'}.`,
        { op: `add "${o.word}"` },
      );
    } else if (o.kind === 'search') {
      const found = search(root, o.word);
      outputs.push(found);
      emit(
        found ? 'HIT' : 'MISS',
        o.word,
        `search("${o.word}"): ${found ? 'the walk ends on a node flagged as a word end → true' : 'no stored word ends here (the walk fails or its last node has no word flag) → false'}.`,
        { op: `search "${o.word}"`, found, result: found ? 'true' : 'false' },
        found ? 'good' : 'bad',
      );
    } else {
      const suggestions = suggest(root, o.prefix, o.limit);
      outputs.push(suggestions);
      emit(
        'SUGGEST',
        suggestions.join(', ') || '[]',
        `suggest("${o.prefix}", ${o.limit}): ${
          suggestions.length === 0
            ? 'no stored word starts with this prefix → []'
            : `a DFS in letter order under the prefix node returns the first ${o.limit} words it reaches (or all of them if there are fewer) → [${suggestions.join(', ')}]`
        }.`,
        { op: `suggest "${o.prefix}"`, suggestions, result: suggestions.join(', ') },
        'good',
      );
    }
  }

  emit(
    'DONE',
    'done',
    `Done. search/suggest returned ${formatOutputs(outputs)}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<DictState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isSuggest = s.op.startsWith('suggest');
  const isSearch = s.op.startsWith('search');
  const queryMatch = /"([^"]*)"/.exec(s.op);
  const queryArg = queryMatch?.[1] ?? '';

  const step = s.done ? 3 : isSuggest ? 2 : isSearch ? 1 : 0;
  const tone = s.found === false ? 'bad' : s.found === true || isSuggest || s.done ? 'good' : 'now';

  const suggestSet = new Set(s.suggestions);
  const sortedWords = [...s.words].sort();

  const wordTokens: TokenSpec[] = sortedWords.map((w, i) => {
    const inSuggest = suggestSet.has(w);
    const isExactSearch = isSearch && w === queryArg;
    const isPrefixMatch = isSuggest && queryArg.length > 0 && w.startsWith(queryArg);
    const wasFresh = prev && !prev.words.includes(w);
    return {
      id: `word-${w}`,
      text: w,
      idx: i,
      sub: isExactSearch
        ? 'HIT · END'
        : inSuggest
          ? `DFS #${s.suggestions.indexOf(w) + 1}`
          : isPrefixMatch
            ? 'cut by limit'
            : wasFresh
              ? '+added'
              : 'word=true',
      state: isExactSearch || inSuggest ? 'hit' : isPrefixMatch || wasFresh ? 'active' : 'stored',
    };
  });

  const outItems: OutputItem[] = s.outputs.map((val, i) => ({
    text: Array.isArray(val) ? `[${val.join(', ')}]` : String(val),
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
    tag: val === false ? 'miss' : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'walk prefix in trie',
        'check node.word flag',
        'lexicographic DFS up to limit',
        'return result',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'words', v: s.words.length, tone: 'mem' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.found !== null
          ? [{ k: 'found', v: String(s.found), tone: (s.found ? 'good' : 'bad') as 'good' | 'bad' }]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={s.op ? `${s.op} → ${s.result || '[]'}` : `Dictionary(${s.words.length} words)`}
          tone={tone}
          pills={[
            { label: 'dictionary', value: `${s.words.length} words`, tone: 'mem' },
            ...(isSearch && s.found !== null
              ? [
                  {
                    label: 'word flag',
                    value: s.found ? 'true (exact word)' : 'false (prefix/missing)',
                    tone: (s.found ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
            ...(isSuggest
              ? [
                  {
                    label: 'suggestions',
                    value: `[${s.suggestions.join(', ')}]`,
                    tone: 'good' as const,
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Trie Terminal Words — Sorted Lexicographically (a → z DFS Order)"
          tag={
            isSuggest
              ? `prefix "${queryArg}" → ${s.suggestions.length} emitted`
              : `${sortedWords.length} terminal nodes`
          }
          tagTone={s.found === false ? 'bad' : 'look'}
        >
          <TokenRow tokens={wordTokens} />
        </Pane>

        <OutputPill
          label="search() / suggest() Return Stream"
          items={outItems}
          tone={s.found === false ? 'bad' : 'good'}
          emptyText="no search or suggest calls yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<DictState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="found" v={s.found === null ? '—' : s.found ? 'yes' : 'no'} />
      <VizStatRow k="suggestions" v={s.suggestions.length ? s.suggestions.join(', ') : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-dictionary-and-spell';
export const title = 'Dictionary and Spell';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'dict1',
      label: 'cat, cats, car, card · search & suggest',
      value: {
        words: ['cat', 'cats', 'car', 'card'],
        ops: [
          { kind: 'search', word: 'cat' },
          { kind: 'search', word: 'ca' },
          { kind: 'suggest', prefix: 'ca', limit: 3 },
        ],
      },
    },
    {
      id: 'dict2',
      label: 'cat added before car · suggest("ca", 2)',
      hint: 'Returns [["car", "cat"]]. Suggestions come back in lexicographic order, not insertion order, so car comes before cat.',
      value: {
        words: ['cat', 'car'],
        ops: [{ kind: 'suggest', prefix: 'ca', limit: 2 }],
      },
    },
    {
      id: 'dict3',
      label: 'addWord, then limited, exact and missing prefixes',
      hint: 'Returns [["bad", "ball", "ban"], true, false, ["bat"], []]. The limit keeps the 3 smallest words under "ba", so bat (stored first) is cut. The repeated ball is stored once. "b" is only a prefix, suggest("bat", 5) includes the prefix word itself, and a prefix with no node returns [].',
      value: {
        words: ['bat', 'ball'],
        ops: [
          { kind: 'add', word: 'bad' },
          { kind: 'add', word: 'ban' },
          { kind: 'add', word: 'ball' },
          { kind: 'suggest', prefix: 'ba', limit: 3 },
          { kind: 'search', word: 'ban' },
          { kind: 'search', word: 'b' },
          { kind: 'suggest', prefix: 'bat', limit: 5 },
          { kind: 'suggest', prefix: 'c', limit: 2 },
        ],
      },
    },
  ] satisfies SampleInput<DictInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DictState | undefined;
    return s?.done
      ? { ok: true, label: formatOutputs(s.outputs) }
      : { ok: false, label: 'incomplete' };
  },
};
