import { useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { problemRoomLine, requireProblemRoom } from '@/lib/memory/memoryLanguage';
import './whyYouBlank.css';

function roomCue(id: Parameters<typeof requireProblemRoom>[0]) {
  const room = requireProblemRoom(id);
  return `${problemRoomLine(room)}. ${room.cue}`;
}

interface BlankProblem {
  /** Catalog problem id — the Memory House door the CTA opens. */
  id: string;
  name: string;
  difficulty: 'medium' | 'hard';
  trap: string;
  fix: string;
  dioramaAnchor: string;
  invariant: string;
}

const BLANK_PROBLEMS: readonly BlankProblem[] = [
  {
    id: 'prep-arrays-trap-rain-water',
    name: 'Trapping Rain Water',
    difficulty: 'hard',
    trap: 'You know the height of each bar, but which wall limits the water above it?',
    fix: 'Find the tallest bar on each side, including the current bar in both searches. The lower of those two heights sets the water level. Subtract the current height.',
    dioramaAnchor:
      'Imagine two walls with a low spot between them. Water spills over the shorter wall first.',
    invariant: 'water[i] = min(maxLeft[i], maxRight[i]) - height[i]',
  },
  {
    id: 'course-schedule',
    name: 'Course Schedule (Cycle Detection)',
    difficulty: 'medium',
    trap: 'A course you’ve seen before might already be complete. Treating every second visit as a cycle can reject a valid schedule.',
    fix: 'Give each course one of three states as you search. A path back to an active course forms a cycle. You can skip a finished course.',
    dioramaAnchor: roomCue('course-schedule'),
    invariant: '0 = unseen, 1 = active, 2 = finished',
  },
  {
    id: 'lru-cache-core',
    name: 'LRU Cache',
    difficulty: 'medium',
    trap: 'A cache hit returns the right value, but the next insertion evicts the key you just used.',
    fix: 'Map each key to its node in a doubly linked list. Move a node to the front on every hit. When full, remove the last real node and its map entry before adding a new key.',
    dioramaAnchor: roomCue('lru-cache-core'),
    invariant: 'onHit(node) → removeNode(node) → insertAfterHead(node)',
  },
  {
    id: 'two-sum-sorted',
    name: 'Two Sum II (Sorted Array)',
    difficulty: 'medium',
    trap: 'You have one pointer at each end of the sorted array. Moving the wrong one could skip the answer.',
    fix: 'If the sum is too large, even the smallest remaining value cannot pair with the rightmost value. Move right inward. If the sum is too small, move left inward. Stop on a match.',
    dioramaAnchor: roomCue('two-sum-sorted'),
    invariant: 'sum == target → return [l + 1, r + 1] | sum > target → r-- | sum < target → l++',
  },
  {
    id: 'merge-intervals-core',
    name: 'Merge Intervals',
    difficulty: 'medium',
    trap: 'Comparing unsorted intervals can leave two overlapping ranges in separate groups.',
    fix: 'Sort by start time. For closed intervals, merge when the next start is at or before the current end. Keep the later end. Otherwise, start a new group.',
    dioramaAnchor:
      'Mark the intervals [1, 4] and [4, 6] on a timeline. Both include 4, so they merge into [1, 6].',
    invariant: 'if next.start <= current.end, current.end = max(current.end, next.end)',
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
          <span className="lb-blank-eyebrow">Coding interview practice</span>
          <h1 className="lb-blank-title">Why You Blank on Coding Problems You Already Solved</h1>
          <p className="lb-blank-lede">
            You recognize the problem but can’t remember the next step. Pick an example and practice
            explaining the decision that unlocks it.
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
                <span>⚠️</span> Where you might get stuck
              </h3>
              <p className="lb-blank-box-body">{problem.trap}</p>
            </div>

            <div className="lb-blank-box fix">
              <h3 className="lb-blank-box-title">
                <span>🛡️</span> How to reason it through
              </h3>
              <p className="lb-blank-box-body">{problem.fix}</p>
            </div>
          </div>

          <div className="lb-blank-anchor-section">
            <div className="lb-blank-anchor-title">Memory cue</div>
            <div className="lb-blank-anchor-quote">&ldquo;{problem.dioramaAnchor}&rdquo;</div>
            <div
              style={{
                fontFamily: 'monospace',
                background: '#040711',
                padding: '0.6rem 0.8rem',
                borderRadius: '4px',
                color: '#38bdf8',
                overflowWrap: 'anywhere',
                fontSize: '0.85rem',
              }}
            >
              {problem.invariant}
            </div>
          </div>

          <div className="lb-blank-cta-bar">
            <span style={{ fontSize: '0.9rem', color: '#94a3b8' }}>
              Close the example and explain the next step in your own words.
            </span>
            <a
              href={buildAppUrl('memory-rooms', `p/${encodeURIComponent(problem.id)}`)}
              className="lb-blank-room-btn"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open {problem.name} in BigO City ↗
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
