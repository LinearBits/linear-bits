import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { NaryTreeBoard, type NaryNode } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface PaliInput {
  s: string;
}

interface PaliState {
  s: string;
  nodes: NaryNode[]; // flat trie: node 0 is the empty-string root
  path: string[]; // path string (root -> current node) per node index
  current: number | null; // trie node index being visited
  visited: boolean[]; // nodes already popped from the DFS
  counted: number[]; // node indices whose path was counted as a new palindrome
  candidate: string | null; // the path string tested at the current node
  isPali: boolean | null; // was the candidate a palindrome?
  isNew: boolean | null; // was it a palindrome we had not seen before?
  seen: string[]; // distinct palindromes collected so far
  count: number; // running answer
  done: boolean;
}

/** A trie node during construction: label + child map keyed by character. */
interface BuildNode {
  label: string;
  path: string;
  children: Map<string, number>;
}

function isPalindrome(str: string): boolean {
  for (let i = 0, j = str.length - 1; i < j; i++, j--) {
    if (str[i]! !== str[j]!) return false;
  }
  return true;
}

/** Build the suffix trie as a flat node list (node 0 = root, path ""). */
function buildSuffixTrie(s: string): { nodes: NaryNode[]; paths: string[] } {
  const build: BuildNode[] = [{ label: 'ε', path: '', children: new Map<string, number>() }];
  for (let i = 0; i < s.length; i++) {
    let node = 0;
    for (let j = i; j < s.length; j++) {
      const ch = s[j]!;
      const existing = build[node]!.children.get(ch!);
      if (existing === undefined) {
        const idx = build.length;
        build.push({
          label: ch,
          path: build[node]!.path + ch,
          children: new Map<string, number>(),
        });
        build[node]!.children.set(ch!, idx);
        node = idx;
      } else {
        node = existing;
      }
    }
  }
  const nodes: NaryNode[] = build.map((b) => ({
    label: b.label,
    children: [...b.children.values()],
  }));
  const paths = build.map((b) => b.path);
  return { nodes, paths };
}

function record({ s }: PaliInput): Frame<PaliState>[] {
  const { nodes, paths } = buildSuffixTrie(s);
  const visited = new Array<boolean>(nodes.length).fill(false);
  const counted: number[] = [];
  const seen: string[] = [];
  let count = 0;

  const { emit, frames } = createPrepRecorder<PaliState>(() => ({
    s,
    nodes,
    path: paths,
    current: null,
    visited: visited.slice(),
    counted: counted.slice(),
    candidate: null,
    isPali: null,
    isNew: null,
    seen: seen.slice(),
    count,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    'Each suffix is inserted into the trie, so each path is one distinct substring. A path counts when it reads the same both ways.',
    {},
  );

  emit(
    'BUILD',
    `${nodes.length - 1} edges`,
    `The suffix trie is built. Every path from the root ε down to a node spells one substring of "${s}"; identical substrings share nodes, so each path is unique. Now we walk the tree in DFS order.`,
    {},
  );

  // Iterative pre-order DFS mirroring findPaliSub, so we can emit a frame per node.
  const stack: number[] = [0];
  while (stack.length > 0) {
    const node = stack.pop()!;
    const candidate = paths[node]!;

    const pali = candidate !== '' && isPalindrome(candidate!);
    const fresh = pali && !seen.includes(candidate!);

    if (node === 0) {
      emit(
        'VISIT',
        'root ε',
        `Start at the root, whose path is the empty string. The empty string is not counted, so we just descend into its children.`,
        { current: 0, candidate: '' },
      );
    } else if (!pali) {
      emit(
        'VISIT',
        `"${candidate}" ✗`,
        `Visit the node whose path spells "${candidate}". Reading it forwards and backwards differs, so it is not a palindrome — skip it and keep exploring deeper paths.`,
        { current: node, candidate, isPali: false, isNew: false },
      );
    } else if (fresh) {
      seen.push(candidate!);
      counted.push(node);
      count++;
      emit(
        'COUNT',
        `"${candidate}" #${count}`,
        `The path "${candidate}" reads the same both ways, and we have not seen it before — record it as distinct palindrome #${count} and increment the count.`,
        { current: node, candidate, isPali: true, isNew: true },
        'good',
      );
    } else {
      emit(
        'DUP',
        `"${candidate}" dup`,
        `The path "${candidate}" is a palindrome, but it is already in our set of seen palindromes, so we do not count it again.`,
        { current: node, candidate, isPali: true, isNew: false },
      );
    }

    visited[node]! = true;
    // Push children in reverse so they pop left-to-right (stable, readable order).
    const kids = nodes[node]!.children;
    for (let k = kids.length - 1; k >= 0; k--) stack.push(kids[k]!);
  }

  emit(
    'DONE',
    `${count} distinct`,
    `The DFS is complete. We found ${count} distinct palindromic substring${count === 1 ? '' : 's'} of "${s}"${seen.length ? `: ${seen.map((p) => `"${p}"`).join(', ')}` : ''}.`,
    { current: null, count, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PaliState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.current === i) return 'team-1';
    if (s.counted.includes(i)) return 'team-2';
    if (s.visited[i]!) return 'team-2';
    return 'team-0';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        s = <span className="font-mono text-ink">"{s.s}"</span>
        {' · count = '}
        <span className="font-mono text-good">{s.count}</span>
      </div>
      <NaryTreeBoard
        nodes={s.nodes}
        nodeClass={nodeClass}
        activeNode={s.current}
        highlightNode={s.current !== null && s.current !== 0 ? s.current : null}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.candidate !== null && s.candidate !== '' ? (
          <>
            path ={' '}
            <span className={cn(s.isNew ? 'text-good' : s.isPali ? 'text-ink' : 'text-ink3')}>
              "{s.candidate}"
            </span>
            {s.isPali !== null && (
              <span className="text-ink3">{s.isPali ? ' · palindrome' : ' · not palindrome'}</span>
            )}
          </>
        ) : (
          <span className="text-ink3">path = ε (root)</span>
        )}
      </div>
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        palindromes {'{'}
        {s.seen.map((p) => `"${p}"`).join(', ')}
        {'}'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PaliState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="s" v={`"${s.s}"`} />
      <VizStatRow k="trie nodes" v={s.nodes.length} />
      <VizStatRow
        k="current path"
        v={s.candidate !== null ? (s.candidate === '' ? 'ε' : `"${s.candidate}"`) : '—'}
      />
      <VizStatRow k="palindrome?" v={s.isPali === null ? '—' : s.isPali ? 'yes' : 'no'} />
      <VizStatRow k="new?" v={s.isNew === null ? '—' : s.isNew ? 'yes' : 'no'} />
      <VizStatRow k="distinct count" v={s.count} />
    </VizInspector>
  );
}

export const manifestId = 'prep-tries-find-distinct-palindromic-sub';
export const title = 'Find Distinct Palindromic Substrings';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The string is aba. How many distinct palindromic substrings does it have?',
    choices: [
      { label: '3. The strings are "a", "aba", and "b"', correct: true },
      { label: '4. The first a and the last a are separate answers' },
      { label: '6. Every substring of aba is a palindrome' },
      { label: '1. Only the whole string aba counts' },
    ],
    explain:
      'a, b, and aba each read the same both ways. The second a is the same path as the first.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"a" and "b" are already counted in aba. What happens to the path aba?',
    choices: [
      { label: 'Count aba. The total is 3. The path ab is not a palindrome', correct: true },
      { label: 'Skip aba. A string longer than one letter is not checked' },
      { label: 'Count ab as well. It sits inside a palindrome' },
      { label: 'Count the last a again. The total becomes 4' },
    ],
    explain:
      'aba reads the same both ways. ab and ba do not, and the second a was already counted.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The path "a" has been counted in aba. What about the last a?',
    choices: [
      { label: 'It uses that same path. It is not a new palindrome', correct: true },
      { label: 'It opens a second path. Repeated letters never share a node' },
      { label: 'The empty root was counted too. The empty string is a palindrome' },
      { label: 'ab was counted too. Every prefix of a palindrome is a palindrome' },
    ],
    explain: 'Both a letters are the string "a", and that suffix is inserted once.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The string is aabb. How many distinct palindromes are there?',
    choices: [
      {
        label: '4. The strings are "a", "aa", "b", and "bb". "ab" is not a palindrome',
        correct: true,
      },
      { label: '6. Both copies of a and both copies of b count' },
      { label: '5. ab is included because it sits between the palindromes' },
      { label: '2. Only the even-length blocks aa and bb count' },
    ],
    explain: 'The single a and the single b are each one path. aa and bb are two more.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each trie path is checked once, and the trie stores every distinct substring. What is the cost?',
    choices: [
      { label: 'O(n³) time and O(n²) space', correct: true },
      { label: 'O(n) time and O(1) space — each path is checked in constant time' },
      { label: 'O(n²) time and O(n) space — one node is stored per input letter' },
      { label: 'O(n²) time and O(n²) space — the palindrome test does not read the path' },
    ],
    explain: 'The trie can hold every substring, and checking a path reads its letters.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'aba', label: 's = "aba"', value: { s: 'aba' } },
    { id: 'aabb', label: 's = "aabb"', value: { s: 'aabb' } },
    {
      id: 'abacaba',
      label: 's = "abacaba" · nested',
      hint: '7 distinct palindromes: a, b, c, aba, aca, bacab, abacaba. "a" appears 4 times and "b" and "aba" twice, but each is one trie node and counts once; "abaca" and "acaba" start and end with a yet are not palindromes.',
      value: { s: 'abacaba' },
    },
  ] satisfies SampleInput<PaliInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PaliState | undefined;
    const n = s?.count ?? 0;
    return { ok: true, label: `${n} distinct palindrome${n === 1 ? '' : 's'}` };
  },
};
