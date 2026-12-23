import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenIcon,
  ChevronDownIcon,
  Code2Icon,
  CopyIcon,
  CheckIcon,
  SparklesIcon,
  CompassIcon,
  LightbulbIcon,
} from 'lucide-react';
import { useBoard } from '@/surfaces/collaboration/board';
import { copyText } from '@/platform/clipboard';
import { cn } from '@/lib/utils/cn';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import { PanelNodeHeader } from '../PanelNodeHeader';
import { useNodeDataChoice } from '../shared/useNodeDataChoice';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';

interface ArticleTopic {
  id: string;
  title: string;
  category: string;
  oneLine: string;
  mentalModel: string;
  rule: string;
  timeComplexity: string;
  spaceComplexity: string;
  takeaways: string[];
  codeSnippets: Record<string, string>;
  lociAnchor: string;
}

const POPULAR_ARTICLES: ArticleTopic[] = [
  {
    id: 'two-pointers',
    title: 'Two Pointers Pattern',
    category: 'Array & Sequence',
    oneLine: 'Converging or equidistant scan over sorted sequences eliminating quadratic search.',
    mentalModel:
      'Imagine two couriers walking toward each other across a bridge. At every step, the sum of their positions determines who advances next, guaranteeing O(N) convergence.',
    rule: 'If sum < target: advance left pointer. If sum > target: retreat right pointer. Terminate when left >= right.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    takeaways: [
      'Input must be sorted or indexed sequentially.',
      'Saves an entire loop level compared to brute-force nested iteration.',
      'Invariants at left and right eliminate search spaces permanently.',
    ],
    codeSnippets: {
      typescript: `function twoPointers(arr: number[], target: number): [number, number] | null {
  let left = 0;
  let right = arr.length - 1;
  while (left < right) {
    const sum = arr[left] + arr[right];
    if (sum === target) return [left, right];
    if (sum < target) left++;
    else right--;
  }
  return null;
}`,
      python: `def two_pointers(arr: list[int], target: int) -> tuple[int, int] | None:
    left, right = 0, len(arr) - 1
    while left < right:
        curr = arr[left] + arr[right]
        if curr == target:
            return (left, right)
        elif curr < target:
            left += 1
        else:
            right -= 1
    return None`,
    },
    lociAnchor: 'Algorithms House — Two Pointers Hall (Pillars & Convergence)',
  },
  {
    id: 'sliding-window',
    title: 'Sliding Window Pattern',
    category: 'Substring & Subarray',
    oneLine:
      'Maintain dynamic or fixed contiguous subarray boundaries to evaluate range properties in linear time.',
    mentalModel:
      'An accordion sliding over an array: expand the right boundary to absorb elements until valid, then shrink the left boundary to restore the invariant.',
    rule: 'Right pointer grows the window; when condition is violated, left pointer shrinks window until valid.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(K) or O(1)',
    takeaways: [
      'Applicable when subarray continuity is strictly required.',
      'Track frequency map or running sum within the current window.',
      'Avoid recomputing the entire window by adding outgoing and incoming elements.',
    ],
    codeSnippets: {
      typescript: `function maxSubarrayLen(nums: number[], k: number): number {
  let left = 0, maxLen = 0, sum = 0;
  for (let right = 0; right < nums.length; right++) {
    sum += nums[right];
    while (sum > k && left <= right) {
      sum -= nums[left++];
    }
    maxLen = Math.max(maxLen, right - left + 1);
  }
  return maxLen;
}`,
      python: `def max_subarray_len(nums: list[int], k: int) -> int:
    left = max_len = curr_sum = 0
    for right in range(len(nums)):
        curr_sum += nums[right]
        while curr_sum > k and left <= right:
            curr_sum -= nums[left]
            left += 1
        max_len = max(max_len, right - left + 1)
    return max_len`,
    },
    lociAnchor: 'Algorithms House — Sliding Glass Gallery',
  },
  {
    id: 'binary-search',
    title: 'Binary Search & Boundary Search',
    category: 'Search & Partition',
    oneLine:
      'Halve monotonic search spaces recursively or iteratively to locate targets in logarithmic time.',
    mentalModel:
      'A phone directory torn in half at every step. If the target precedes the midpoint, discard the entire upper half.',
    rule: 'mid = left + Math.floor((right - left) / 2); compare arr[mid] with target and bisect search range.',
    timeComplexity: 'O(log N)',
    spaceComplexity: 'O(1)',
    takeaways: [
      'Domain must exhibit monotonic ordering or a binary predicate True/False condition.',
      'Be vigilant about integer overflow: use left + (right - left) // 2.',
      'Carefully choose termination condition (left <= right vs left < right).',
    ],
    codeSnippets: {
      typescript: `function binarySearch(arr: number[], target: number): number {
  let left = 0, right = arr.length - 1;
  while (left <= right) {
    const mid = left + Math.floor((right - left) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
      python: `def binary_search(arr: list[int], target: int) -> int:
    left, right = 0, len(arr) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    },
    lociAnchor: 'Algorithms House — Whispering Library of Halves',
  },
  {
    id: 'fast-slow-pointers',
    title: 'Fast & Slow Pointers (Floyd Cycle)',
    category: 'Linked List & State',
    oneLine:
      'Two pointers advancing at speeds 1x and 2x to detect cycles and identify list centers.',
    mentalModel:
      'Two runners on a circular race track: the faster runner is guaranteed to lap and collide with the slower runner if a loop exists.',
    rule: 'slow = slow.next; fast = fast.next.next; if slow === fast, a cycle is present.',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    takeaways: [
      'Detects cycles without extra memory (no Set or Hash Map required).',
      'Can locate the entry point of the cycle with a second equidistant traversal.',
      'Also finds middle node of linked list in a single pass.',
    ],
    codeSnippets: {
      typescript: `function hasCycle(head: ListNode | null): boolean {
  let slow = head, fast = head;
  while (fast !== null && fast.next !== null) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) return true;
  }
  return false;
}`,
      python: `def has_cycle(head: ListNode | None) -> bool:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow == fast:
            return True
    return False`,
    },
    lociAnchor: 'Data Structures Cabin — The Winding Labyrinth',
  },
];

type ArticleTab = 'model' | 'rule' | 'code' | 'loci';

export interface ArticleCardNodeBodyProps extends Partial<
  Pick<PanelNodeBodyProps, 'id' | 'data' | 'headerProps'>
> {
  articleId?: string;
}

export function ArticleCardNodeBody({
  id = 'article-card',
  data = { kind: 'article-card', title: 'Concept Guide', collapsed: false },
  headerProps,
  articleId,
}: ArticleCardNodeBodyProps) {
  const board = useBoard();
  const setNodes = board?.setNodes;
  // A read-only seat sees the pick but cannot change it for the room.
  const canModifyCanvas = useCanModifyCanvas();
  const [selectedId, setSelectedId] = useNodeDataChoice(
    articleId ?? (data?.articleId as string | undefined),
    'two-pointers',
  );
  const [activeTab, setActiveTab] = useState<ArticleTab>('model');
  const [codeLang, setCodeLang] = useState<'typescript' | 'python'>('typescript');
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const currentArticle = useMemo(
    () => POPULAR_ARTICLES.find((a) => a.id === selectedId) ?? POPULAR_ARTICLES[0]!,
    [selectedId],
  );

  const onSelectArticle = useCallback(
    (newId: string) => {
      setSelectedId(newId);
      setNodes?.((current) =>
        current.map((node) => {
          if (node.id === id) {
            const hit = POPULAR_ARTICLES.find((a) => a.id === newId);
            return {
              ...node,
              data: {
                ...node.data,
                articleId: newId,
                title: hit ? `${hit.title} (Concept)` : node.data.title,
              },
            };
          }
          return node;
        }),
      );
    },
    [id, setNodes, setSelectedId],
  );

  const handleCopyCode = useCallback(() => {
    const code = currentArticle.codeSnippets[codeLang] ?? '';
    void copyText(code).then((ok) => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      setCopied(ok);
      if (ok) copiedTimer.current = setTimeout(() => setCopied(false), 1600);
    });
  }, [currentArticle, codeLang]);

  return (
    <div className="article-card-node flex h-full min-h-0 w-full flex-col overflow-hidden bg-panel text-ink">
      {headerProps ? (
        <PanelNodeHeader
          {...headerProps}
          inlineToolbar={
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <div className="relative flex items-center">
                <select
                  value={selectedId}
                  onChange={(e) => onSelectArticle(e.target.value)}
                  disabled={!canModifyCanvas}
                  className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                  aria-label="Select Concept Article"
                >
                  {POPULAR_ARTICLES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
              </div>
              <span className="rounded bg-accent/15 px-1.5 py-0.5 text-2xs font-semibold text-accent">
                {currentArticle.category}
              </span>
            </div>
          }
        />
      ) : (
        <div className="flex items-center justify-between border-b border-edge bg-panel2/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <BookOpenIcon className="h-4 w-4 text-accent" />
            <span className="text-xs font-semibold text-ink">Concept Guide</span>
            <div className="relative flex items-center">
              <select
                value={selectedId}
                onChange={(e) => onSelectArticle(e.target.value)}
                disabled={!canModifyCanvas}
                className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                aria-label="Select Concept Article"
              >
                {POPULAR_ARTICLES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
            </div>
          </div>
          <span className="rounded bg-accent/15 px-1.5 py-0.5 text-2xs font-semibold text-accent">
            {currentArticle.category}
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-edge bg-panel2/40 px-3 py-1.5">
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('model')}
          className={cn(
            'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition',
            activeTab === 'model'
              ? 'bg-accent/15 text-accent shadow-sm'
              : 'text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          <LightbulbIcon className="h-3 w-3" />
          <span>Mental Model</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('rule')}
          className={cn(
            'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition',
            activeTab === 'rule'
              ? 'bg-accent/15 text-accent shadow-sm'
              : 'text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          <CompassIcon className="h-3 w-3" />
          <span>Invariant Rule</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('code')}
          className={cn(
            'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition',
            activeTab === 'code'
              ? 'bg-accent/15 text-accent shadow-sm'
              : 'text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          <Code2Icon className="h-3 w-3" />
          <span>Pattern Code</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('loci')}
          className={cn(
            'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition',
            activeTab === 'loci'
              ? 'bg-accent/15 text-accent shadow-sm'
              : 'text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          <SparklesIcon className="h-3 w-3" />
          <span>Palace Loci</span>
        </button>
      </div>

      {/* Content Area */}
      <div className="nodrag flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
        {/* Masthead summary */}
        <div className="rounded-lg border border-edge/60 bg-panel2/30 p-3">
          <p className="text-xs leading-relaxed text-ink2">{currentArticle.oneLine}</p>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="font-mono text-2xs font-semibold text-good bg-good/10 px-2 py-0.5 rounded">
              Time: {currentArticle.timeComplexity}
            </span>
            <span className="font-mono text-2xs font-semibold text-team1 bg-team1/10 px-2 py-0.5 rounded">
              Space: {currentArticle.spaceComplexity}
            </span>
          </div>
        </div>

        {activeTab === 'model' && (
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink3">
              Spatial Mental Model
            </h4>
            <div className="rounded-md border border-accent/25 bg-accent/5 p-3">
              <p className="text-xs leading-relaxed text-ink">{currentArticle.mentalModel}</p>
            </div>
            <div className="space-y-1.5 pt-1">
              <h5 className="text-xs font-semibold text-ink3 uppercase tracking-wider">
                Key Takeaways
              </h5>
              <ul className="space-y-1 text-xs text-ink2">
                {currentArticle.takeaways.map((t, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-accent mt-0.5">•</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'rule' && (
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink3">
              Core Invariant Rule
            </h4>
            <div className="rounded-md border border-good/30 bg-good/5 p-3.5">
              <p className="font-mono text-xs leading-relaxed text-good font-medium">
                {currentArticle.rule}
              </p>
            </div>
            <p className="text-xs text-ink3 leading-relaxed">
              Preserve this invariant on every cycle step. If the condition branches, update state
              without breaking the termination guarantee.
            </p>
          </div>
        )}

        {activeTab === 'code' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setCodeLang('typescript')}
                  className={cn(
                    'rounded px-2 py-0.5 text-xs font-medium transition',
                    codeLang === 'typescript'
                      ? 'bg-accent/20 text-accent font-semibold'
                      : 'text-ink3 hover:text-ink',
                  )}
                >
                  TypeScript
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setCodeLang('python')}
                  className={cn(
                    'rounded px-2 py-0.5 text-xs font-medium transition',
                    codeLang === 'python'
                      ? 'bg-accent/20 text-accent font-semibold'
                      : 'text-ink3 hover:text-ink',
                  )}
                >
                  Python
                </button>
              </div>
              <button
                tabIndex={0}
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-xs font-medium text-ink3 hover:text-ink"
              >
                {copied ? (
                  <>
                    <CheckIcon className="h-3 w-3 text-good" />
                    <span className="text-good">Copied!</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded border border-edge bg-[var(--surface-code,#090d16)] p-3 font-mono text-xs leading-relaxed text-ink2">
              <code>{currentArticle.codeSnippets[codeLang]}</code>
            </pre>
          </div>
        )}

        {activeTab === 'loci' && (
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink3">
              Memory Palace Placement
            </h4>
            <div className="rounded-lg border border-edge bg-panel2/50 p-3.5 flex items-start gap-2.5">
              <SparklesIcon className="h-4 w-4 shrink-0 text-accent mt-0.5" />
              <div>
                <span className="text-xs font-semibold text-ink block">
                  {currentArticle.lociAnchor}
                </span>
                <p className="mt-1 text-xs text-ink3 leading-relaxed">
                  Anchored into the Linear Memory Palace architecture. Connect this card to a Scene
                  Card on the board to traverse visual mnemonic anchors together.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
