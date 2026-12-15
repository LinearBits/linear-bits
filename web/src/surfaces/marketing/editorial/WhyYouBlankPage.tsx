import { useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { problemRoomLine, requireProblemRoom } from '@/lib/memory/memoryLanguage';
import './whyYouBlank.css';

const TWO_SUM_SORTED_ROOM = requireProblemRoom('two-sum-sorted');

interface BlankProblem {
  /** Catalog problem id — the Memory House door the CTA opens. */
  id: string;
  name: string;
  difficulty: 'medium' | 'hard';
  trap: string;
  fix: string;
  roomName: string;
  dioramaAnchor: string;
  invariant: string;
}

const BLANK_PROBLEMS: readonly BlankProblem[] = [
  {
    id: 'prep-arrays-trap-rain-water',
    name: 'Trapping Rain Water',
    difficulty: 'hard',
    trap: 'Trying to track water volume cell-by-cell or getting confused by 2D bar height boundaries under time pressure. The brain tries to compute area before identifying the boundary.',
    fix: 'The Two-Pillar Fulcrum Invariant: The water trapped over any bar depends ONLY on the shorter of the maximum walls seen so far. Move inward from the lower wall.',
    roomName: 'Water Reservoir Chamber',
    dioramaAnchor:
      'Two stone floodgates on opposite banks. Whichever floodgate is lower must advance forward because the taller gate guarantees water cannot escape.',
    invariant: 'if (maxLeft < maxRight) { left++; } else { right--; }',
  },
  {
    id: 'course-schedule',
    name: 'Course Schedule (Cycle Detection)',
    difficulty: 'medium',
    trap: 'Confusing normal visited nodes with current recursion call-stack ancestors. Under stress, a simple graph cycle turns into endless recursion or false positives.',
    fix: 'Three-State Traffic Light Invariant: 0 = unvisited, 1 = currently on the traversal stack (cycle if revisited!), 2 = safely resolved with no cycles.',
    roomName: 'Clockwork Gear Courtyard',
    dioramaAnchor:
      'A brass clock tower where gears turn. If a gear connects back into its own moving axle, the machine halts immediately.',
    invariant: 'visited[node] === 1 // Back-edge detected: cycle exists!',
  },
  {
    id: 'lru-cache-core',
    name: 'LRU Cache',
    difficulty: 'medium',
    trap: 'Pointer soup panic: updating doubly-linked list nodes without maintaining the dummy head/tail invariants, resulting in null pointer exceptions in live screens.',
    fix: 'Sentinel Dummy Guards: Dummy head and dummy tail never change. Every insertion happens at head.next; every eviction pops tail.prev.',
    roomName: 'Library of Revolving Scrolls',
    dioramaAnchor:
      'A velvet rope with two brass stanchions. Incoming scrolls hang directly behind the front stanchion; dusty scrolls drop into the cellar before the back stanchion.',
    invariant: 'removeNode(node); insertAfterHead(node);',
  },
  {
    id: 'two-sum-sorted',
    name: 'Two Sum II (Sorted Array)',
    difficulty: 'medium',
    trap: 'Over-engineering with hash maps and wasting $O(N)$ space, or losing track of which pointer moves when sum exceeds target.',
    fix: 'The sorted-order invariant: because the array is sorted, sum > target strictly demands a smaller number (R moves left). No guessing required.',
    roomName: `${TWO_SUM_SORTED_ROOM.guide}’s room`,
    dioramaAnchor: `${problemRoomLine(TWO_SUM_SORTED_ROOM)}. ${TWO_SUM_SORTED_ROOM.cue}`,
    invariant: 'sum > target ? r-- : l++;',
  },
  {
    id: 'merge-intervals-core',
    name: 'Merge Intervals',
    difficulty: 'medium',
    trap: 'Trying to compare intervals out of order or mutating the list while iterating. Panic ensues when handling non-overlapping adjacent items.',
    fix: 'Sort by Start Time First: Once ordered by start, interval A and interval B only overlap if B.start <= A.end. Take max(A.end, B.end).',
    roomName: 'The Train Depot Shed',
    dioramaAnchor:
      'Train departure tracks. Arrange by departure minute: if the second train arrives before the first leaves, merge the schedule block.',
    invariant: 'if (curr.start <= prev.end) prev.end = Math.max(prev.end, curr.end);',
  },
];

export function WhyYouBlankPage() {
  useSeoRoute('why-you-blank');
  const [selectedId, setSelectedId] = useState(BLANK_PROBLEMS[0]!.id);

  const problem = BLANK_PROBLEMS.find((p) => p.id === selectedId) ?? BLANK_PROBLEMS[0]!;

  return (
    <div className="lb-blank-container" data-testid="why-you-blank-page">
      <div className="lb-blank-wrap">
        <header>
          <span className="lb-blank-eyebrow">Cognitive Psychology of Technical Screens</span>
          <h1 className="lb-blank-title">Why You Blank on Coding Problems You Already Solved</h1>
          <p className="lb-blank-lede">
            You solved the problem last week. In the interview, your mind goes blank. This is not a
            lack of intelligence&mdash;it is working memory collapse caused by rote syntax training.
          </p>
        </header>

        <nav className="lb-blank-problem-selector" aria-label="Select problem guide">
          {BLANK_PROBLEMS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={selectedId === p.id}
              className={`lb-blank-problem-btn ${selectedId === p.id ? 'active' : ''}`}
              onClick={() => setSelectedId(p.id)}
            >
              {p.name}
            </button>
          ))}
        </nav>

        <article className="lb-blank-card">
          <header className="lb-blank-card-header">
            <h2 className="lb-blank-problem-name">{problem.name}</h2>
            <span className={`lb-blank-difficulty ${problem.difficulty}`}>
              {problem.difficulty}
            </span>
          </header>

          <div className="lb-blank-grid">
            <div className="lb-blank-box trap">
              <h3 className="lb-blank-box-title">
                <span>⚠️</span> The Cognitive Trap Under Anxiety
              </h3>
              <p className="lb-blank-box-body">{problem.trap}</p>
            </div>

            <div className="lb-blank-box fix">
              <h3 className="lb-blank-box-title">
                <span>🛡️</span> The Tactile Spatial Fix
              </h3>
              <p className="lb-blank-box-body">{problem.fix}</p>
            </div>
          </div>

          <div className="lb-blank-anchor-section">
            <div className="lb-blank-anchor-title">
              Memory room anchor &middot; {problem.roomName}
            </div>
            <div className="lb-blank-anchor-quote">&ldquo;{problem.dioramaAnchor}&rdquo;</div>
            <div
              style={{
                fontFamily: 'monospace',
                background: '#040711',
                padding: '0.6rem 0.8rem',
                borderRadius: '4px',
                color: '#38bdf8',
                fontSize: '0.85rem',
              }}
            >
              Invariant: {problem.invariant}
            </div>
          </div>

          <div className="lb-blank-cta-bar">
            <span style={{ fontSize: '0.9rem', color: '#94a3b8' }}>
              Encode this invariant into your spatial long-term memory.
            </span>
            <a
              href={buildAppUrl('memory-rooms', `p/${encodeURIComponent(problem.id)}`)}
              className="lb-blank-room-btn"
              target="_blank"
              rel="noopener noreferrer"
            >
              Walk {problem.roomName} in BigO City ↗
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
