import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder, mergeState, type LoosePartial } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  vizText,
} from '@linear-anim/runtime';
import { NaryTreeBoard, type NaryNode } from '@linear-anim/runtime';

// A trie op we replay against the freshly built structure. `insert` grows the
// tree; `search`/`startsWith` only walk it, returning a boolean.
interface TrieOp {
  kind: 'insert' | 'search' | 'startsWith';
  word: string;
}

interface TrieInput {
  ops: TrieOp[];
}

// The trie stored as a flat node list so NaryTreeBoard can draw it. Node 0 is
// the root (empty label). `letter[i]!` is the char on the incoming edge to node
// i, `isEnd[i]!` flags a completed word. children maps a letter to a node index
// per node (Go's `children [26]*TrieNode`, but sparse here).
interface TrieState {
  labels: string[]; // per-node display label (root = "•")
  children: number[][]; // per-node child indices (drawing order)
  isEnd: boolean[]; // per-node end-of-word flag
  active: number | null; // node the cursor sits on right now
  edge: number | null; // node whose incoming edge we just walked / created
  matched: number[]; // node indices on the path the current op has confirmed
  op: string; // human-readable current operation, e.g. `search("app")`
  result: boolean | null; // boolean result of a completed search/startsWith
  results: boolean[]; // answers of every search/startsWith so far, in call order
  done: boolean;
}

function record({ ops }: TrieInput): Frame<TrieState>[] {
  // Growing trie. Node 0 is the root. Each node has a 26-way child map keyed by
  // letter; we also keep a drawing-order children list for the board.
  const labels: string[] = ['•'];
  const drawKids: number[][] = [[]];
  const isEnd: boolean[] = [false];
  const childMap: Record<string, number>[] = [{}];
  const results: boolean[] = [];

  const snapshot = (over: LoosePartial<TrieState>): TrieState =>
    mergeState(
      {
        labels: labels.slice(),
        children: drawKids.map((cs) => cs.slice()),
        isEnd: isEnd.slice(),
        active: null,
        edge: null,
        matched: [],
        op: '',
        result: null,
        results: results.slice(),
        done: false,
      },
      over,
    );

  const { emit, frames } = createPrepRecorder<TrieState>(
    () => ({
      ...snapshot({}),
    }),
    {
      merge: (_base, partial) => snapshot(partial),
    },
  );

  emit(
    'INIT',
    `${ops.length} ops`,
    `Insert creates a missing edge and sets isEnd. Search needs isEnd. startsWith only walks.`,
    { active: 0 },
  );

  const insert = (word: string) => {
    let node = 0;
    const path = [0];
    emit(
      'OP',
      `insert("${word}")`,
      `insert("${word}"): start at the root and descend one letter at a time, creating a child node whenever the branch is missing.`,
      { active: 0, matched: [0], op: `insert("${word}")` },
    );
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      if (childMap[node]![ch!] === undefined) {
        const created = labels.length;
        labels.push(ch!);
        drawKids.push([]);
        isEnd.push(false);
        childMap.push({});
        childMap[node]![ch!] = created;
        drawKids[node]!.push(created);
        node = created;
        path.push(node);
        emit(
          'CREATE',
          `+'${ch}'`,
          `No '${ch}' edge existed under ${i === 0 ? 'the root' : `"${word.slice(0, i)}"`}, so create a new node for '${ch}' and move onto it — the path now spells "${word.slice(0, i + 1)}". This is why insert can add nodes.`,
          { active: node, edge: node, matched: path.slice(), op: `insert("${word}")` },
          'good',
        );
      } else {
        node = childMap[node]![ch!]!;
        path.push(node);
        emit(
          'WALK',
          `→'${ch}'`,
          `The '${ch}' edge already exists (shared prefix "${word.slice(0, i + 1)}"), so just walk onto the existing node — no new node needed.`,
          { active: node, edge: node, matched: path.slice(), op: `insert("${word}")` },
        );
      }
    }
    isEnd[node]! = true;
    emit(
      'END',
      `isEnd("${word}")`,
      `Reached the last letter of "${word}". Mark this node isEnd = true so a later search knows a full word ends here.`,
      { active: node, matched: path.slice(), op: `insert("${word}")` },
      'good',
    );
  };

  const runQuery = (kind: 'search' | 'startsWith', word: string) => {
    const label = `${kind}("${word}")`;
    let node = 0;
    const path = [0];
    emit(
      'OP',
      label,
      `${label}: walk the trie letter by letter from the root. ${
        kind === 'search'
          ? 'If any edge is missing, or the final node is not isEnd, the word is not present.'
          : 'We only need every letter to exist — isEnd does not matter for a prefix.'
      }`,
      { active: 0, matched: [0], op: label },
    );
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const next = childMap[node]![ch!];
      if (next === undefined) {
        results.push(false);
        emit(
          'MISS',
          `no '${ch}'`,
          `There is no '${ch}' edge under the current node, so the walk fails immediately. ${label} returns false.`,
          { active: node, matched: path.slice(), op: label, result: false, done: false },
          'bad',
        );
        return false;
      }
      node = next;
      path.push(node);
      emit(
        'WALK',
        `→'${ch}'`,
        `Matched '${ch}' — step onto its node and keep walking. The confirmed prefix so far is "${word.slice(0, i + 1)}".`,
        { active: node, edge: node, matched: path.slice(), op: label },
      );
    }
    if (kind === 'startsWith') {
      results.push(true);
      emit(
        'HIT',
        `true`,
        `Every letter of the prefix "${word}" exists in the trie, so startsWith returns true — regardless of whether this node is isEnd.`,
        { active: node, matched: path.slice(), op: label, result: true },
        'good',
      );
      return true;
    }
    const ok = isEnd[node]!;
    results.push(ok);
    emit(
      ok ? 'HIT' : 'MISS',
      ok ? 'true' : 'not isEnd',
      ok
        ? `All letters matched and this node is isEnd = true, so "${word}" was inserted as a full word. search returns true.`
        : `All letters matched, but this node is isEnd = false — "${word}" is only a prefix of some word, not a full word. search returns false.`,
      { active: node, matched: path.slice(), op: label, result: ok },
    );
    return ok;
  };

  for (const op of ops) {
    if (op.kind === 'insert') insert(op.word);
    else runQuery(op.kind, op.word);
  }

  // The answer is every search/startsWith result, in call order.
  const answer = `[${results.join(', ')}]`;
  emit(
    'DONE',
    answer,
    `All operations complete. The search and startsWith answers, in call order, are ${answer}. Each call walks at most s edges for a word or prefix of length s, so it costs O(s) time; insert may add up to s nodes, while search and startsWith use O(1) extra space.`,
    { active: 0, op: 'all calls done', done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<TrieState>) {
  const s = frame.state;
  const matchedSet = new Set(s.matched);
  const boardNodes: NaryNode[] = s.labels.map((label, i) => ({
    label: s.isEnd[i]! ? `${label}•` : label,
    children: s.children[i]!,
  }));
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (matchedSet.has(i)) return 'team-2';
    return 'team-0';
  };
  const curLabel = s.active !== null ? (s.active === 0 ? 'root' : s.labels[s.active]!) : '—';
  const rail = (
    <>
      <RailGroup label="op">
        <RailStat k="call" v={s.op || '—'} />
        <RailStat k="nodes" v={s.labels.length} />
        <RailStat k="cursor" v={curLabel} tone="accent" />
        <RailStat k="path" v={s.matched.length ? s.matched.length - 1 : 0} />
        <RailStat k="answers" v={`[${s.results.join(', ')}]`} />
      </RailGroup>
      {s.result !== null && (
        <RailResult label="result" value={String(s.result)} tone={s.result ? 'good' : 'bad'} />
      )}
    </>
  );
  const cursorIsEnd = s.active !== null ? s.isEnd[s.active]! : null;
  return (
    <VizStage rail={rail}>
      <div className="board-area">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className={cn(vizText.xs, 'uppercase tracking-[0.08em] text-ink3')}>call</span>
          <span
            className={cn(
              'rounded-md border border-accent/50 px-1.5 py-0.5 font-mono',
              vizText.sm,
              'text-ink',
            )}
          >
            {s.op || '—'}
          </span>
          {cursorIsEnd !== null && (
            <span
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono',
                vizText.sm,
                cursorIsEnd ? 'border-good/40 text-good' : 'border-edge text-ink2',
              )}
            >
              isEnd {String(cursorIsEnd)}
            </span>
          )}
          {s.results.map((ok, index) => (
            <span
              key={index}
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono',
                vizText.sm,
                ok ? 'border-good/40 text-good' : 'border-bad/40 text-bad',
              )}
            >
              {String(ok)}
            </span>
          ))}
        </div>
        <NaryTreeBoard
          nodes={boardNodes}
          nodeClass={nodeClass}
          activeNode={s.active}
          highlightNode={s.edge}
        />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<TrieState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.active;
  return (
    <VizInspector>
      <VizStatRow k="operation" v={s.op || '—'} />
      <VizStatRow k="nodes" v={s.labels.length} />
      <VizStatRow k="cursor node" v={cur !== null ? (cur === 0 ? 'root' : s.labels[cur]!) : '—'} />
      <VizStatRow k="isEnd(cursor)" v={cur !== null ? String(s.isEnd[cur]!) : '—'} />
      <VizStatRow k="path length" v={s.matched.length ? s.matched.length - 1 : 0} />
      <VizStatRow k="result" v={s.result !== null ? String(s.result) : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-tries-implement-trie-methods';
export const title = 'Implement trie methods';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'insert("cat") then startsWith("ca") is true and search("car") is false. Why is the prefix true?',
    choices: [
      { label: 'startsWith requires isEnd on the last node' },
      { label: 'The path c → a exists, even though no word ends there', correct: true },
      { label: 'search("car") created the missing r edge' },
      { label: '"ca" was inserted as its own word' },
    ],
    explain:
      'startsWith only checks that every letter has an edge. isEnd is what search uses to require a full word.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'insert("app") and insert("apple") share a prefix. What does search("ap") return?',
    choices: [
      { label: 'true, because the path a → p exists' },
      { label: 'false: "ap" is only a prefix, so its node is not isEnd', correct: true },
      { label: 'true, because "apple" contains those letters' },
      { label: 'false, because the shared prefix was copied into a second tree' },
    ],
    explain: 'A matching path is not a stored word unless insert set isEnd on that exact node.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'After insert("apple"), search("app") is false. insert("app") then search("app") is true. What changed?',
    choices: [
      { label: 'A second copy of a → p → p was created' },
      { label: 'No new node. insert only set isEnd on the existing "app" node', correct: true },
      { label: 'search created the missing edges' },
      { label: 'The "apple" node was unmarked' },
    ],
    explain:
      'Insert walks existing edges and creates a child only when the letter is missing, then sets isEnd.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which lookup breaks the trie?',
    choices: [
      { label: 'startsWith returns true when every letter has an edge' },
      { label: 'search returns false when the last node is not isEnd' },
      { label: 'search creates the missing edge, the way insert does', correct: true },
      { label: 'insert reuses the shared prefix instead of copying it' },
    ],
    explain: 'Search and startsWith are read-only. A missing edge returns false immediately.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'A word has s letters. What do insert and search cost?',
    choices: [
      {
        label: 'O(s) time for insert/search; O(s) space on insert, O(1) extra on search',
        correct: true,
      },
      { label: 'O(1) for both, because the root answers immediately' },
      { label: 'O(26^s) time, because every missing letter is explored' },
      { label: 'O(n) space on search, because the trie is copied' },
    ],
    explain: 'Each letter is one edge. Insert may create nodes. Search and startsWith only walk.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'trie1',
      // Insert "app" and "apple" (shared prefix "app"), then query.
      // search("app") = true (isEnd set), search("ap") = false (prefix only),
      // startsWith("app") = true → answers [true, false, true].
      label: 'app, apple · search/prefix',
      hint: 'Returns [true, false, true]. search("app") is true because insert("app") set isEnd on its last node; search("ap") is false because "ap" is only a prefix; startsWith("app") is true because the whole path exists.',
      value: {
        ops: [
          { kind: 'insert', word: 'app' },
          { kind: 'insert', word: 'apple' },
          { kind: 'search', word: 'app' },
          { kind: 'search', word: 'ap' },
          { kind: 'startsWith', word: 'app' },
        ] satisfies TrieOp[],
      },
    },
    {
      id: 'trie2',
      // Insert "cat", then a failing search on a missing branch.
      // search("car") walks c→a then misses 'r' → answers [true, false].
      label: 'cat · miss on car',
      hint: 'Returns [true, false]. startsWith("ca") is true because the path c→a exists even though no word ends there; search("car") is false because there is no \'r\' edge under "ca".',
      value: {
        ops: [
          { kind: 'insert', word: 'cat' },
          { kind: 'startsWith', word: 'ca' },
          { kind: 'search', word: 'car' },
        ] satisfies TrieOp[],
      },
    },
    {
      id: 'trie3',
      // A word inserted after a longer word that contains it only flips isEnd;
      // a search can also run past the end of a stored word.
      label: 'apple first · app added later',
      hint: 'Returns [false, true, false, false]. After insert("apple"), search("app") is false: the path exists but no word ends there. insert("app") creates no node and only sets isEnd, so search("app") becomes true. search("apples") finds no \'s\' edge after the "e" node, and startsWith("b") fails at the root.',
      value: {
        ops: [
          { kind: 'insert', word: 'apple' },
          { kind: 'search', word: 'app' },
          { kind: 'insert', word: 'app' },
          { kind: 'search', word: 'app' },
          { kind: 'search', word: 'apples' },
          { kind: 'startsWith', word: 'b' },
        ] satisfies TrieOp[],
      },
    },
  ] satisfies SampleInput<TrieInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TrieState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
