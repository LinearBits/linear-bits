import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import {
  DIRECTIONS,
  colsOf,
  neighbourOf,
  pruneReason,
  type TrailDirection,
  type TrailState,
} from '../engine/trail';
import { layoutPrefixTree } from '@/surfaces/learning/dojo/games/shared/prefixTreeLayout';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { useTrailBoard } from '../WordSearchGameProvider';

const COL = 44;
const ROW = 34;
const PAD = 18;

function TriePanel({ state }: { state: TrailState }) {
  const layout = useMemo(() => layoutPrefixTree(state.trie, 'alphabetical'), [state.trie]);
  const { placed, byIndex, rows, depth } = layout;
  const head = state.nodes[state.nodes.length - 1] ?? 0;
  const onPath = useMemo(() => new Set(state.nodes), [state.nodes]);
  const width = PAD * 2 + Math.max(depth, 1) * COL;
  const height = PAD * 2 + Math.max(rows - 1, 0) * ROW;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className="trail-board__trie"
      role="group"
      aria-label="Dictionary trie"
    >
      {placed.map((node) => {
        const parent = state.trie[node.index]!.parent;
        if (parent === null) return null;
        const from = byIndex.get(parent);
        if (!from) return null;
        return (
          <line
            key={`edge-${node.index}`}
            x1={PAD + from.depth * COL}
            y1={PAD + from.row * ROW}
            x2={PAD + node.depth * COL}
            y2={PAD + node.row * ROW}
            className={cn(
              'trail-trie__edge',
              onPath.has(node.index) && onPath.has(parent) && 'trail-trie__edge--path',
            )}
          />
        );
      })}
      {placed.map((node) => {
        const data = state.trie[node.index]!;
        const x = PAD + node.depth * COL;
        const y = PAD + node.row * ROW;
        return (
          <g key={`node-${node.index}`}>
            <circle
              cx={x}
              cy={y}
              r={13}
              className={cn(
                'trail-trie__node',
                data.word !== null && 'trail-trie__node--word',
                onPath.has(node.index) && 'trail-trie__node--path',
                node.index === head && state.trail.length > 0 && 'trail-trie__node--head',
              )}
            />
            <text x={x} y={y + 4.5} textAnchor="middle" className="trail-trie__letter">
              {data.letter || '·'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const WordSearchBoard = memo(function WordSearchBoard() {
  const { level, state, spelled, owed, upcomingStart, claimable, complete, handleKey } =
    useTrailBoard();
  const cols = colsOf(level);
  const rows = level.rows.length;
  const head = state.trail[state.trail.length - 1] ?? -1;
  const depthOf = useMemo(
    () => new Map(state.trail.map((cell, index) => [cell, index])),
    [state.trail],
  );
  // What the walk sees from the head: each direction's verdict, and which are
  // spent. Cells already on the trail are left out — they wear the marked
  // styling and their depth badge, which says more than 'pruned' would.
  const spent = state.tried[state.tried.length - 1] ?? 0;
  const verdicts = useMemo(() => {
    if (head < 0) return new Map<number, 'spent' | 'owed' | 'pruned' | 'fits'>();
    const map = new Map<number, 'spent' | 'owed' | 'pruned' | 'fits'>();
    for (let direction = 0; direction < 4; direction += 1) {
      const cell = neighbourOf(level, head, direction as TrailDirection);
      if (cell < 0 || state.trail.includes(cell)) continue;
      if (direction < spent) map.set(cell, 'spent');
      else if (owed === direction) map.set(cell, 'owed');
      else if (pruneReason(level, state, direction as TrailDirection) === null)
        map.set(cell, 'fits');
      else map.set(cell, 'pruned');
    }
    return map;
  }, [head, level, owed, spent, state]);

  const word = level.words[0]!;

  return (
    <div data-dojo-shake className="trail-board" role="group" aria-label="Letter grid word search">
      <div className="trail-board__side">
        {level.mode === 'single' ? (
          <div className="trail-board__word" aria-label={`Word ${word}`}>
            {[...word].map((letter, index) => (
              <span
                key={index}
                className={cn(
                  'trail-letter',
                  index < state.trail.length && 'trail-letter--matched',
                  index === state.trail.length && state.trail.length > 0 && 'trail-letter--next',
                  index === state.trail.length && state.trail.length === 0 && 'trail-letter--first',
                )}
              >
                {letter}
              </span>
            ))}
          </div>
        ) : (
          <TriePanel state={state} />
        )}
        <p className="trail-board__ask">
          {complete
            ? state.outcome === 'found'
              ? `${word} traced`
              : 'scan exhausted'
            : state.trail.length === 0
              ? upcomingStart >= 0
                ? `scan at cell ${upcomingStart + 1} · s starts there`
                : 'nothing left can start · s ends the scan'
              : claimable
                ? `${spelled} — a whole word · e claims`
                : owed !== null
                  ? `${spelled} · next ${DIRECTIONS[owed].name} (${DIRECTIONS[owed].key})`
                  : `${spelled} · dry — u restores`}
        </p>
        {level.mode === 'trie' ? (
          <div className="trail-board__found" role="list" aria-label="Claimed words">
            {level.words.map((entry) => (
              <span
                key={entry}
                role="listitem"
                className={cn('trail-found', state.found.includes(entry) && 'trail-found--claimed')}
              >
                {entry}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Fluid tracks: the grid shares its row with the side panel, so column
          widths are a share of the grid's own box, never of the whole stage. */}
      <div
        role="grid"
        aria-label={`${rows} by ${cols} letter grid`}
        className={cn('trail-board__grid', complete && 'vim-maze-board--complete')}
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          aspectRatio: `${cols} / ${rows}`,
          maxWidth: `calc(${cols} * 5.25rem)`,
        }}
      >
        {Array.from({ length: rows * cols }, (_, cell) => {
          const letter = level.rows[Math.floor(cell / cols)]![cell % cols]!;
          const depth = depthOf.get(cell);
          const onTrail = depth !== undefined;
          const verdict = verdicts.get(cell);
          const row = Math.floor(cell / cols);
          const col = cell % cols;
          // A live neighbour verdict outranks 'the scan is past this cell'.
          const scanned = cell <= state.scanAt && !onTrail && verdict === undefined;
          const isHead = cell === head && !complete;
          const isUpcoming = state.trail.length === 0 && cell === upcomingStart && !complete;
          return (
            <div
              key={cell}
              role="gridcell"
              data-parity={(row + col) % 2}
              aria-label={`${letter} at row ${row + 1}, column ${col + 1}${onTrail ? `, marked ${depth! + 1}` : ''}${verdict === 'owed' ? ', next' : ''}`}
              className={cn(
                'trail-cell',
                scanned && 'trail-cell--scanned',
                onTrail && 'trail-cell--marked',
                isHead && 'trail-cell--head',
                cell === upcomingStart && 'trail-cell--upcoming',
                verdict === 'owed' && 'trail-cell--owed',
                verdict === 'fits' && 'trail-cell--fits',
                verdict === 'spent' && 'trail-cell--spent',
                verdict === 'pruned' && 'trail-cell--pruned',
              )}
            >
              {isUpcoming && (
                <DojoCellActionTab
                  action={upcomingStart >= 0 ? 'Start scan' : 'End scan'}
                  actionKey="s"
                  icon="⚡"
                  onClick={() => handleKey('s')}
                  variant="matrix"
                />
              )}
              {isHead && (
                <DojoCellActionTab
                  action={
                    claimable
                      ? `Claim "${claimable}"`
                      : owed !== null
                        ? `Step ${DIRECTIONS[owed].name}`
                        : 'Backtrack'
                  }
                  actionKey={claimable ? 'e' : owed !== null ? DIRECTIONS[owed].key : 'u'}
                  icon={
                    claimable
                      ? '★'
                      : owed !== null
                        ? owed === 0
                          ? '←'
                          : owed === 1
                            ? '↓'
                            : owed === 2
                              ? '↑'
                              : '→'
                        : '⌫'
                  }
                  onClick={() =>
                    handleKey(claimable ? 'e' : owed !== null ? DIRECTIONS[owed].key : 'u')
                  }
                  variant="matrix"
                />
              )}
              <span className="trail-cell__letter">{onTrail ? '#' : letter}</span>
              {onTrail ? <span className="trail-cell__depth">{depth! + 1}</span> : null}
              {onTrail ? (
                <span className="trail-cell__under" aria-hidden>
                  {letter}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
});
