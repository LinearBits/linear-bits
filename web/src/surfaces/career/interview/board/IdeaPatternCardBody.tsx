/**
 * Pattern card — an algorithm pattern reference: identification cues,
 * invariants and code templates (two pointers, sliding window, monotonic
 * stack, top-K…).
 *
 * The chosen pattern is a setting (one undo step); the search is this viewer's
 * own. Templates are solutions: a candidate whose host hides solutions sees
 * the cue and invariant only, with no copy or insert.
 */
import { memo, useState } from 'react';
import {
  CheckIcon,
  Code2Icon,
  CopyIcon,
  FilePlus2Icon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
} from 'lucide-react';
import {
  AlgoButton,
  AlgoEmpty,
  AlgoFar,
  AlgoSelect,
  commitMeta,
  hidesSolutions,
  useCopied,
} from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect } from './IdeaSettingsControls';
import { isImeComposing } from '@/lib/utils/keyboard';

interface PatternData {
  id: string;
  name: string;
  category: string;
  cue: string;
  invariant: string;
  timeSpace: string;
  template: string;
  canonicalProblems: string[];
}

const PATTERNS: PatternData[] = [
  {
    id: 'two-pointers',
    name: 'Two Pointers (Inward / Same Direction)',
    category: 'Arrays & Strings',
    cue: 'Sorted array, searching for pair sums, partitioning, or reversing in-place.',
    invariant: 'left <= right; eliminate a whole row/subrange each step without backtracking.',
    timeSpace: 'Time: O(N) · Space: O(1)',
    canonicalProblems: ['Two Sum II', '3Sum', 'Trapping Rain Water', 'Container With Most Water'],
    template: `function twoPointers(arr: number[], target: number) {
  let left = 0, right = arr.length - 1;
  while (left < right) {
    const sum = arr[left] + arr[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;
    else right--;
  }
  return [-1, -1];
}`,
  },
  {
    id: 'sliding-window',
    name: 'Sliding Window (Dynamic / Fixed Size)',
    category: 'Subarrays & Strings',
    cue: 'Contiguous subarray/substring satisfying a constraint (longest, shortest, exact sum).',
    invariant: 'Expand right to make valid; contract left as soon as invariant is violated.',
    timeSpace: 'Time: O(N) · Space: O(K) hash map',
    canonicalProblems: [
      'Longest Substring Without Repeating Characters',
      'Minimum Window Substring',
      'Max Consecutive Ones III',
    ],
    template: `function slidingWindow(s: string) {
  const counts = new Map<string, number>();
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    counts.set(ch, (counts.get(ch) || 0) + 1);
    while (/* condition invalid */ counts.get(ch)! > 1) {
      counts.set(s[left], counts.get(s[left])! - 1);
      left++;
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}`,
  },
  {
    id: 'monotonic-stack',
    name: 'Monotonic Stack',
    category: 'Stack & Ranges',
    cue: 'Next Greater Element, Previous Smaller Element, or Largest Rectangle boundary.',
    invariant:
      'Stack elements are strictly increasing/decreasing; pop when incoming breaks monotonicity.',
    timeSpace: 'Time: O(N) amortized · Space: O(N)',
    canonicalProblems: [
      'Daily Temperatures',
      'Largest Rectangle in Histogram',
      'Next Greater Element',
    ],
    template: `function nextGreater(nums: number[]): number[] {
  const res = new Array(nums.length).fill(-1);
  const stack: number[] = []; // store indices
  for (let i = 0; i < nums.length; i++) {
    while (stack.length > 0 && nums[i] > nums[stack[stack.length - 1]]) {
      const prevIdx = stack.pop()!;
      res[prevIdx] = nums[i];
    }
    stack.push(i);
  }
  return res;
}`,
  },
  {
    id: 'binary-search-answer',
    name: 'Binary Search on Solution Space',
    category: 'Searching & Optimization',
    cue: 'Optimization problem ("min of max" or "max of min") with a monotonic feasibility predicate.',
    invariant: 'P(x) is monotonic (F F F T T T). Search range [low, high] contracts to threshold.',
    timeSpace: 'Time: O(N · log(range)) · Space: O(1)',
    canonicalProblems: [
      'Koko Eating Bananas',
      'Split Array Largest Sum',
      'Capacity To Ship Packages',
    ],
    template: `function minSpeed(piles: number[], h: number): number {
  let low = 1, high = Math.max(...piles);
  let ans = high;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (canFinish(piles, mid, h)) {
      ans = mid;
      high = mid - 1; // Try smaller speed
    } else {
      low = mid + 1;
    }
  }
  return ans;
}`,
  },
  {
    id: 'fast-slow',
    name: 'Fast & Slow Pointers (Floyd Cycle)',
    category: 'Linked List & Cycles',
    cue: 'Detecting loop/cycle in a pointer structure or finding the midpoint in one pass.',
    invariant: 'Distance between fast and slow increases by 1 each step modulo cycle length.',
    timeSpace: 'Time: O(N) · Space: O(1)',
    canonicalProblems: [
      'Linked List Cycle II',
      'Find the Duplicate Number',
      'Middle of Linked List',
    ],
    template: `function detectCycle(head: ListNode | null) {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) {
      let ptr = head;
      while (ptr !== slow) {
        ptr = ptr!.next;
        slow = slow!.next;
      }
      return ptr; // start of cycle
    }
  }
  return null;
}`,
  },
  {
    id: 'union-find',
    name: 'Disjoint Set Union (DSU with Path Compression)',
    category: 'Graph & Connectivity',
    cue: 'Dynamic connectivity, cycle detection in undirected graphs, Kruskal MST, connected components.',
    invariant: 'Tree height kept nearly flat via rank + find path compression.',
    timeSpace: 'Time: O(α(N)) ≈ O(1) · Space: O(N)',
    canonicalProblems: ['Redundant Connection', 'Number of Provinces', 'Accounts Merge'],
    template: `class UnionFind {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    if (this.parent[x] !== x) this.parent[x] = this.find(this.parent[x]);
    return this.parent[x];
  }
  union(x: number, y: number): boolean {
    const rootX = this.find(x), rootY = this.find(y);
    if (rootX === rootY) return false;
    this.parent[rootX] = rootY;
    return true;
  }
}`,
  },
];

const PATTERN_OPTIONS = PATTERNS.map((item) => ({ value: item.id, label: item.name }));

function readPattern(note: IdeaNote): PatternData {
  return PATTERNS.find((item) => item.id === note.meta.patternId) ?? PATTERNS[0]!;
}

/** Patterns whose name, category, cue or canonical problems mention `query`. */
export function searchPatterns(query: string): PatternData[] {
  const q = query.trim().toLowerCase();
  if (!q) return PATTERNS;
  return PATTERNS.filter((item) =>
    [item.name, item.category, item.cue, ...item.canonicalProblems].some((text) =>
      text.toLowerCase().includes(q),
    ),
  );
}

/** Drop the template beside this card as its own code card. */
function insertTemplate({ note, env }: Pick<IdeaNodeBodyProps, 'note' | 'env'>) {
  const pattern = readPattern(note);
  const id = env.addLinked(
    note.id,
    { kind: 'code', title: pattern.name, body: pattern.template, language: 'typescript' },
    { label: 'template' },
  );
  if (id) env.notify(`Added the ${pattern.name} template as a code card`);
}

const IdeaPatternCardBody = memo(function IdeaPatternCardBody(props: IdeaNodeBodyProps) {
  const { note, board, env, far } = props;
  const [search, setSearch] = useState('');
  const [copied, copy] = useCopied();
  const pattern = readPattern(note);
  const hidden = hidesSolutions(env);
  const canEdit = board.canEdit;

  if (far) return <AlgoFar icon={TargetIcon} title={pattern.name} detail={pattern.timeSpace} />;

  const matches = searchPatterns(search);
  // The current pick stays listed while a search hides it, so the select never shows a stale value.
  const options = (
    matches.some((item) => item.id === pattern.id) ? matches : [pattern, ...matches]
  ).map((item) => ({ value: item.id, label: item.name }));
  const choose = (patternId: string) => {
    if (patternId !== pattern.id) commitMeta(board, note.id, { patternId });
  };

  return (
    <div className="idea-algo idea-pattern">
      <div className="idea-algo__bar">
        <AlgoSelect
          label="Pattern"
          value={pattern.id}
          options={options}
          disabled={!canEdit}
          className="idea-pattern__select"
          onChange={choose}
        />
        <label className="idea-algo__search">
          <SearchIcon size={11} aria-hidden />
          <input
            type="search"
            aria-label="Search patterns"
            placeholder="Search…"
            value={search}
            disabled={!canEdit}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !isImeComposing(event) && matches[0]) {
                event.preventDefault();
                choose(matches[0].id);
              } else if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                // First Escape clears the search; the next hands the keyboard back to the card.
                event.preventDefault();
                event.stopPropagation();
                if (search) setSearch('');
                else focusCard(event.currentTarget);
              }
            }}
          />
        </label>
      </div>
      {search.trim() ? (
        <p className="idea-algo__foot" role="status">
          {matches.length
            ? `${matches.length} match${matches.length === 1 ? '' : 'es'} — Enter picks the first`
            : 'No pattern matches that search.'}
        </p>
      ) : null}

      <section className="idea-algo__panel" aria-label={pattern.name}>
        <div className="idea-algo__kicker">
          <span>
            <SparklesIcon size={11} aria-hidden /> {pattern.category}
          </span>
          <span className="idea-algo__mono">{pattern.timeSpace}</span>
        </div>
        <p>
          <b>When to use:</b> {pattern.cue}
        </p>
        <p>
          <b>Invariant:</b> {pattern.invariant}
        </p>
        <ul className="idea-algo__chips" aria-label="Canonical problems">
          {pattern.canonicalProblems.map((problem) => (
            <li key={problem} className="idea-algo__chip">
              {problem}
            </li>
          ))}
        </ul>
      </section>

      {hidden ? (
        <AlgoEmpty>The host has hidden solutions, so the code template is not shown.</AlgoEmpty>
      ) : (
        <section className="idea-algo__code" aria-label="Code template">
          <div className="idea-algo__kicker">
            <span>
              <Code2Icon size={11} aria-hidden /> Template
            </span>
            <span className="idea-algo__row">
              <AlgoButton
                icon={copied ? CheckIcon : CopyIcon}
                onClick={() => copy(pattern.template)}
              >
                {copied ? 'Copied' : 'Copy'}
              </AlgoButton>
              {canEdit ? (
                <AlgoButton icon={FilePlus2Icon} onClick={() => insertTemplate(props)}>
                  Insert as code card
                </AlgoButton>
              ) : null}
            </span>
          </div>
          <pre className="idea-algo__mono">{pattern.template}</pre>
        </section>
      )}
    </div>
  );
});

function IdeaPatternSettings({ note, board }: IdeaNodeBodyProps) {
  return (
    <SettingsRow label="Pattern">
      <SettingsSelect
        label="Pattern"
        value={readPattern(note).id}
        options={PATTERN_OPTIONS}
        disabled={!board.canEdit}
        onChange={(patternId) => commitMeta(board, note.id, { patternId })}
      />
    </SettingsRow>
  );
}

export const PATTERN_ARCHETYPE_NODE: IdeaNodeKindModule = {
  kind: 'pattern-archetype',
  label: 'Pattern',
  icon: TargetIcon,
  size: { width: 440, height: 360 },
  minSize: { width: 340, height: 260 },
  Body: IdeaPatternCardBody,
  Settings: IdeaPatternSettings,
  edit: 'none',
  summary: (note) => {
    const pattern = readPattern(note);
    return `Pattern: ${pattern.name} — ${pattern.cue}`;
  },
  actions: (props): IdeaNodeAction[] =>
    hidesSolutions(props.env)
      ? []
      : [
          {
            id: 'pattern-insert-code',
            label: 'Insert as code card',
            icon: FilePlus2Icon,
            group: 'create',
            primary: true,
            disabled: !props.board.canEdit,
            run: () => insertTemplate(props),
          },
        ],
};
