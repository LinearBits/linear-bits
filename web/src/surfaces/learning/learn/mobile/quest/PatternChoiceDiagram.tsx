import { useId } from 'react';
import type {
  PatternIconKey,
  PatternQuestChoice,
  PatternQuestQuestion,
} from '@/content/patternQuests/types';
import { patternPromptCue } from './patternChoiceReview';

const SEQUENCE_ICONS = new Set<PatternIconKey>([
  'binary-search',
  'two-pointers',
  'sliding-window',
  'sorting',
  'prefix-sum',
  'greedy',
]);
const GRAPH_ICONS = new Set<PatternIconKey>([
  'bfs',
  'dfs',
  'union-find',
  'topo',
  'dijkstra',
  'tree',
  'trie',
  'linked-list',
  'recursion',
]);
const TABLE_ICONS = new Set<PatternIconKey>(['dp', 'hash-map', 'matrix', 'bitmask', 'math']);
const LINEAR_ICONS = new Set<PatternIconKey>(['stack', 'queue', 'heap', 'stream']);

const ICON_HINTS: Record<PatternIconKey, readonly [string, string, string]> = {
  bfs: ['visit a level', 'queue neighbors', 'mark seen'],
  dfs: ['choose a branch', 'go deeper', 'backtrack'],
  'binary-search': ['set low / high', 'check midpoint', 'discard half'],
  'two-pointers': ['compare ends', 'move one side', 'keep invariant'],
  'sliding-window': ['add at right', 'check window', 'remove at left'],
  sorting: ['order values', 'scan neighbors', 'place result'],
  dp: ['base cases', 'reuse states', 'store answer'],
  greedy: ['take safe move', 'update best', 'never undo'],
  backtracking: ['choose', 'explore', 'undo'],
  'union-find': ['find roots', 'union groups', 'test connected'],
  heap: ['best at root', 'push or pop', 'restore order'],
  stack: ['push', 'peek top', 'pop'],
  queue: ['remove front', 'process', 'add rear'],
  'hash-map': ['read key', 'lookup value', 'update entry'],
  trie: ['read character', 'follow edge', 'check terminal'],
  tree: ['start at root', 'visit children', 'combine result'],
  bitmask: ['encode state', 'toggle a bit', 'test mask'],
  'prefix-sum': ['build prefix', 'subtract bounds', 'answer range'],
  math: ['identify rule', 'simplify', 'compute'],
  intervals: ['sort by start', 'check overlap', 'merge or keep'],
  topo: ['take indegree 0', 'remove node', 'unlock next'],
  dijkstra: ['take closest', 'relax edges', 'repeat'],
  combo: ['first technique', 'handoff state', 'second technique'],
  recursion: ['define base', 'solve smaller', 'return result'],
  'linked-list': ['keep head', 'follow next', 'rewire safely'],
  matrix: ['choose a cell', 'move in grid', 'mark state'],
  stream: ['read item', 'update state', 'emit result'],
};

const COMBO_VISUALS: readonly [RegExp, PatternIconKey][] = [
  [/window/i, 'sliding-window'],
  [/binary/i, 'binary-search'],
  [/pointer|fast.?slow|scan ends|from ends|both ends/i, 'two-pointers'],
  [/prefix/i, 'prefix-sum'],
  [/sort|ordered?/i, 'sorting'],
  [/bfs|level order/i, 'bfs'],
  [/dfs|depth first/i, 'dfs'],
  [/dijkstra|shortest path/i, 'dijkstra'],
  [/topological|indegree/i, 'topo'],
  [/union.?find|disjoint/i, 'union-find'],
  [/backtrack|permutation|combination/i, 'backtracking'],
  [/memo|dynamic programming|\bdp\b/i, 'dp'],
  [/heap|priority/i, 'heap'],
  [/stack/i, 'stack'],
  [/queue/i, 'queue'],
  [/trie|prefix tree/i, 'trie'],
  [/linked|rewire|\bnext\b/i, 'linked-list'],
  [/tree|ancestor|subtree/i, 'tree'],
  [/matrix|grid|corner|row.?column/i, 'matrix'],
  [/interval|overlap/i, 'intervals'],
  [/hash|last.?seen|frequency|count map|\bset\b/i, 'hash-map'],
  [/bit|mask/i, 'bitmask'],
  [/greedy/i, 'greedy'],
  [/stream/i, 'stream'],
  [/math|gcd|modulo/i, 'math'],
];

function visualIconForChoice(choice: PatternQuestChoice): PatternIconKey {
  if (choice.icon !== 'combo') return choice.icon;
  return COMBO_VISUALS.find(([pattern]) => pattern.test(choice.label))?.[1] ?? 'combo';
}

function SequenceVisual({ icon, arrowId }: { icon: PatternIconKey; arrowId: string }) {
  const values = ['2', '1', '5', '1', '3', '2'];
  return (
    <g>
      {values.map((value, index) => {
        const x = 55 + index * 42;
        const active =
          icon === 'sliding-window'
            ? index >= 1 && index <= 3
            : icon === 'two-pointers'
              ? index === 0 || index === values.length - 1
              : icon === 'binary-search'
                ? index >= 1 && index <= 4
                : index === 2;
        return (
          <g key={`${value}-${index}`}>
            <rect
              className={
                active
                  ? 'pattern-answer__cell pattern-answer__cell--active'
                  : 'pattern-answer__cell'
              }
              x={x}
              y="51"
              width="32"
              height="32"
              rx="7"
            />
            <text className="pattern-answer__value" x={x + 16} y="71" textAnchor="middle">
              {value}
            </text>
          </g>
        );
      })}
      {icon === 'sliding-window' ? (
        <>
          <path className="pattern-answer__accent-line" d="M 95 45 v -7 h 116 v 7" />
          <path
            className="pattern-answer__accent-line"
            markerEnd={`url(#${arrowId})`}
            d="M 105 95 H 205"
          />
          <text className="pattern-answer__label" x="155" y="108" textAnchor="middle">
            slide right
          </text>
        </>
      ) : null}
      {icon === 'two-pointers' ? (
        <>
          <path className="pattern-answer__pointer" d="M 71 45 l -6 -8 h 12 z" />
          <path className="pattern-answer__pointer" d="M 281 45 l -6 -8 h 12 z" />
          <text className="pattern-answer__label" x="71" y="101" textAnchor="middle">
            left →
          </text>
          <text className="pattern-answer__label" x="281" y="101" textAnchor="middle">
            ← right
          </text>
        </>
      ) : null}
      {icon === 'binary-search' ? (
        <>
          <text className="pattern-answer__label" x="113" y="99" textAnchor="middle">
            low
          </text>
          <text className="pattern-answer__label" x="176" y="99" textAnchor="middle">
            mid
          </text>
          <text className="pattern-answer__label" x="239" y="99" textAnchor="middle">
            high
          </text>
        </>
      ) : null}
    </g>
  );
}

function GraphVisual({ arrowId }: { arrowId: string }) {
  const nodes = [
    [180, 39],
    [104, 77],
    [256, 77],
    [68, 112],
    [140, 112],
    [220, 112],
    [292, 112],
  ] as const;
  return (
    <g>
      {nodes.slice(1).map((node, index) => {
        const parent = nodes[Math.floor(index / 2)]!;
        return (
          <path
            key={`${node[0]}-${node[1]}`}
            className="pattern-answer__line"
            markerEnd={`url(#${arrowId})`}
            d={`M ${parent[0]} ${parent[1] + 10} L ${node[0]} ${node[1] - 10}`}
          />
        );
      })}
      {nodes.map((node, index) => (
        <g key={`${node[0]}-${node[1]}`}>
          <circle
            className={
              index === 0
                ? 'pattern-answer__node pattern-answer__node--active'
                : 'pattern-answer__node'
            }
            cx={node[0]}
            cy={node[1]}
            r="11"
          />
          <text className="pattern-answer__value" x={node[0]} y={node[1] + 3} textAnchor="middle">
            {String.fromCharCode(65 + index)}
          </text>
        </g>
      ))}
    </g>
  );
}

function TableVisual({ icon, arrowId }: { icon: PatternIconKey; arrowId: string }) {
  const matrix = icon === 'matrix';
  return (
    <g>
      {Array.from({ length: matrix ? 12 : 8 }, (_, index) => {
        const cols = matrix ? 4 : 8;
        const row = Math.floor(index / cols);
        const col = index % cols;
        const width = matrix ? 34 : 32;
        const x = matrix ? 104 + col * 38 : 42 + col * 35;
        const y = matrix ? 38 + row * 25 : 62;
        return (
          <g key={index}>
            <rect
              className={
                index === (matrix ? 6 : 4)
                  ? 'pattern-answer__cell pattern-answer__cell--active'
                  : 'pattern-answer__cell'
              }
              x={x}
              y={y}
              width={width}
              height={matrix ? 20 : 28}
              rx="6"
            />
            <text
              className="pattern-answer__value"
              x={x + width / 2}
              y={y + (matrix ? 14 : 18)}
              textAnchor="middle"
            >
              {index}
            </text>
          </g>
        );
      })}
      <path
        className="pattern-answer__accent-line"
        markerEnd={`url(#${arrowId})`}
        d={matrix ? 'M 122 115 H 236' : 'M 82 105 H 232'}
      />
      <text className="pattern-answer__label" x="180" y={matrix ? 128 : 122} textAnchor="middle">
        {matrix ? 'move through valid cells' : 'reuse earlier state'}
      </text>
    </g>
  );
}

function LinearVisual({ icon, arrowId }: { icon: PatternIconKey; arrowId: string }) {
  const stack = icon === 'stack' || icon === 'heap';
  return (
    <g>
      {['A', 'B', 'C', 'D'].map((value, index) => {
        const x = stack ? 145 : 85 + index * 50;
        const y = stack ? 106 - index * 19 : 65;
        return (
          <g key={value}>
            <rect
              className={
                index === 3
                  ? 'pattern-answer__cell pattern-answer__cell--active'
                  : 'pattern-answer__cell'
              }
              x={x}
              y={y}
              width={stack ? 70 : 40}
              height={stack ? 17 : 34}
              rx="6"
            />
            <text
              className="pattern-answer__value"
              x={x + (stack ? 35 : 20)}
              y={y + (stack ? 12 : 21)}
              textAnchor="middle"
            >
              {value}
            </text>
          </g>
        );
      })}
      <path
        className="pattern-answer__accent-line"
        markerEnd={`url(#${arrowId})`}
        d={stack ? 'M 233 43 V 59 H 218' : 'M 74 113 H 290'}
      />
      <text
        className="pattern-answer__label"
        x={stack ? 238 : 180}
        y={stack ? 43 : 127}
        textAnchor={stack ? 'start' : 'middle'}
      >
        {stack ? 'top changes here' : 'front → rear'}
      </text>
    </g>
  );
}

function IntervalVisual() {
  return (
    <g>
      <rect className="pattern-answer__interval" x="58" y="50" width="126" height="14" rx="7" />
      <rect
        className="pattern-answer__interval pattern-answer__interval--active"
        x="142"
        y="78"
        width="152"
        height="14"
        rx="7"
      />
      <rect className="pattern-answer__overlap" x="142" y="43" width="42" height="58" rx="5" />
      <text className="pattern-answer__label" x="163" y="113" textAnchor="middle">
        overlap
      </text>
    </g>
  );
}

function ComboVisual({ arrowId }: { arrowId: string }) {
  return (
    <g>
      {['input', 'pattern', 'answer'].map((label, index) => {
        const x = 50 + index * 105;
        return (
          <g key={label}>
            <rect
              className={
                index === 2
                  ? 'pattern-answer__field pattern-answer__field--active'
                  : 'pattern-answer__field'
              }
              x={x}
              y="52"
              width="76"
              height="52"
              rx="10"
            />
            <text className="pattern-answer__label" x={x + 38} y="82" textAnchor="middle">
              {label}
            </text>
            {index < 2 ? (
              <path
                className="pattern-answer__line"
                markerEnd={`url(#${arrowId})`}
                d={`M ${x + 80} 78 H ${x + 101}`}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

function StrategyVisual({ icon, arrowId }: { icon: PatternIconKey; arrowId: string }) {
  if (SEQUENCE_ICONS.has(icon)) return <SequenceVisual icon={icon} arrowId={arrowId} />;
  if (GRAPH_ICONS.has(icon)) return <GraphVisual arrowId={arrowId} />;
  if (TABLE_ICONS.has(icon)) return <TableVisual icon={icon} arrowId={arrowId} />;
  if (LINEAR_ICONS.has(icon)) return <LinearVisual icon={icon} arrowId={arrowId} />;
  if (icon === 'intervals') return <IntervalVisual />;
  if (icon === 'backtracking') return <GraphVisual arrowId={arrowId} />;
  return <ComboVisual arrowId={arrowId} />;
}

export function PatternChoiceDiagram({
  question,
  choice,
}: {
  question: PatternQuestQuestion;
  choice: PatternQuestChoice;
}) {
  const arrowId = useId().replace(/:/g, '');
  const visualIcon = visualIconForChoice(choice);
  const hints = ICON_HINTS[visualIcon];
  const cue = patternPromptCue(question);
  return (
    <svg
      className="pattern-answer"
      viewBox="0 0 360 184"
      role="img"
      aria-label={`${choice.label}: ${choice.correct ? 'correct strategy' : 'why this approach fails'}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <marker id={arrowId} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path
            className={
              choice.correct ? 'pattern-answer__arrow is-correct' : 'pattern-answer__arrow is-wrong'
            }
            d="M 0 0 L 7 3.5 L 0 7 z"
          />
        </marker>
      </defs>
      <rect className="pattern-answer__backdrop" x="1" y="1" width="358" height="182" rx="14" />
      <text className="pattern-answer__eyebrow" x="15" y="20">
        {choice.correct ? 'WHY THIS WORKS' : 'WHY THIS FAILS HERE'}
      </text>
      <g
        className={
          choice.correct
            ? 'pattern-answer__strategy is-correct'
            : 'pattern-answer__strategy is-wrong'
        }
      >
        <StrategyVisual icon={visualIcon} arrowId={arrowId} />
      </g>
      <g className="pattern-answer__cue">
        <rect x="15" y="162" width="330" height="15" rx="7.5" />
        <text x="24" y="172">
          {`cue: ${cue.slice(0, 38)}`}
        </text>
      </g>
      <g className="pattern-answer__steps">
        {hints.map((hint, index) => {
          const x = 17 + index * 109;
          return (
            <g key={hint}>
              <rect x={x} y="137" width="102" height="18" rx="9" />
              <text x={x + 9} y="149" textAnchor="middle">
                {index + 1}
              </text>
              <text x={x + 17} y="149">
                {hint}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
