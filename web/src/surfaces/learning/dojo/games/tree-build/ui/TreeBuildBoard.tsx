import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import {
  isEmptyRange,
  isSettled,
  referenceTree,
  type PlantLevel,
  type PlantSide,
  type PlantSlot,
} from '../engine/plant';
import { useTreeBuildBoard } from '../TreeBuildGameProvider';

const NODE_R = 16;
const HOLE_R = 13;
const NULL_R = 8;
/** Clear air between two neighbouring slots, whatever their radii. */
const GAP_X = 15;
const GAP_Y = 58;
const PAD = 30;

/** How much room the slot at this reference position needs on each side. */
function halfWidth(slot: PlantSlot): number {
  return slot.kind === 'node' ? NODE_R : NULL_R;
}

interface Point {
  x: number;
  y: number;
}

/**
 * Every slot the finished tree will hold — planted nodes and sealed nulls alike —
 * gets its own inorder column, so a hole is drawn where its subtree will stand
 * and nothing shifts as the build fills in. The pitch between two columns is
 * set by the pair it separates, so a stream of mostly-nulls stays legible on a
 * phone instead of stretching the board out at a node's full width.
 */
function layout(level: PlantLevel): { points: Map<string, Point>; width: number; height: number } {
  const points = new Map<string, Point>();
  let x = PAD;
  let previous: number | null = null;
  let depthMax = 0;
  const place = (slot: PlantSlot, path: string, depth: number): void => {
    depthMax = Math.max(depthMax, depth);
    if (slot.kind === 'node') place(slot.left, `${path}L`, depth + 1);
    const half = halfWidth(slot);
    if (previous !== null) x += previous + GAP_X + half;
    previous = half;
    points.set(path, { x, y: PAD + depth * GAP_Y });
    if (slot.kind === 'node') place(slot.right, `${path}R`, depth + 1);
  };
  let reference: PlantSlot;
  try {
    reference = referenceTree(level);
  } catch {
    reference = { kind: 'hole' };
  }
  place(reference, '', 0);
  return {
    points,
    width: x + PAD,
    height: PAD * 2 + depthMax * GAP_Y,
  };
}

interface Drawn {
  path: string;
  slot: PlantSlot;
  parent: string | null;
}

/** The slots that exist right now, parents before children. */
function collect(slot: PlantSlot, path: string, parent: string | null, out: Drawn[]): void {
  out.push({ path, slot, parent });
  if (slot.kind !== 'node') return;
  collect(slot.left, `${path}L`, path, out);
  collect(slot.right, `${path}R`, path, out);
}

function SourceStrip() {
  const { level, state, slot, range, complete } = useTreeBuildBoard();
  const onHole = slot.kind === 'hole';
  const inRange = (index: number) => index >= range.lo && index <= range.hi;

  if (level.mode === 'stream') {
    return (
      <div className="plant-board__source">
        <p className="plant-board__source-label">
          preorder stream · index {Math.min(state.next, level.tokens.length)} of{' '}
          {level.tokens.length}
        </p>
        <div className="plant-board__cells" role="list" aria-label="Preorder tokens">
          {level.tokens.map((token, index) => (
            <span
              key={index}
              role="listitem"
              className={cn(
                'plant-cell',
                token === null && 'plant-cell--null',
                index < state.next && 'plant-cell--used',
                index === state.next && !complete && 'plant-cell--head',
              )}
              aria-label={`${token === null ? 'null' : token}${index === state.next ? ', next' : index < state.next ? ', consumed' : ''}`}
            >
              {token === null ? 'ø' : token}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const rangeText = complete
    ? 'every range settled'
    : isEmptyRange(range)
      ? `this hole owns [${range.lo}, ${range.hi}] — empty`
      : `this ${onHole ? 'hole' : 'node'} owns [${range.lo}, ${range.hi}] · ${countLabel(range.hi - range.lo + 1, 'value')}`;

  return (
    <div className="plant-board__source">
      <p className="plant-board__source-label">
        {level.mode === 'array' ? 'sorted array' : 'sorted list · head advances on t'} · {rangeText}
      </p>
      <div
        className={cn('plant-board__cells', level.mode === 'list' && 'plant-board__cells--list')}
        role="list"
        aria-label={level.mode === 'array' ? 'Sorted array' : 'Sorted linked list'}
      >
        {level.tokens.map((token, index) => {
          const used = level.mode === 'list' && index < state.next;
          const head = level.mode === 'list' && index === state.next && !complete;
          // The picker only exists while a live range is being chosen from —
          // an empty range parks it outside itself, and nothing is ringed then.
          const picked =
            level.mode === 'array' &&
            onHole &&
            !complete &&
            !isEmptyRange(range) &&
            index === state.picker;
          const live = !complete && inRange(index);
          return (
            <span
              key={index}
              role="listitem"
              className="plant-board__cellwrap"
              aria-label={`index ${index}, ${token}${picked ? ', picker' : ''}${head ? ', head' : ''}${used ? ', taken' : ''}`}
            >
              <span
                className={cn(
                  'plant-cell',
                  live && 'plant-cell--live',
                  !live && !complete && 'plant-cell--out',
                  used && 'plant-cell--used',
                  head && 'plant-cell--head',
                  picked && 'plant-cell--picker',
                )}
              >
                {token}
              </span>
              <span className="plant-board__index" aria-hidden>
                {index}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

export const TreeBuildBoard = memo(function TreeBuildBoard() {
  const { level, state, complete, handleKey } = useTreeBuildBoard();
  const { points, width, height } = useMemo(() => layout(level), [level]);
  const drawn = useMemo(() => {
    const out: Drawn[] = [];
    collect(state.root, '', null, out);
    return out;
  }, [state.root]);
  const cursorPath = state.path.join('');

  return (
    <div
      data-dojo-shake
      className="plant-board"
      role="group"
      aria-label={`Rebuilding a binary tree from a ${level.mode === 'stream' ? 'preorder stream' : level.mode === 'list' ? 'sorted linked list' : 'sorted array'}`}
    >
      <SourceStrip />
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="plant-board__svg w-full min-w-0 max-w-[46rem] max-h-[46vh] select-none"
        role="img"
        aria-label={`${countLabel(state.planted, 'node')} planted, ${countLabel(state.sealed, 'null')} sealed`}
      >
        {drawn.map(({ path, parent }) => {
          if (parent === null) return null;
          const from = points.get(parent);
          const to = points.get(path);
          if (!from || !to) return null;
          return (
            <line
              key={`edge-${path}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className="plant-board__edge"
              strokeLinecap="round"
            />
          );
        })}
        {drawn.map(({ path, slot }) => {
          const point = points.get(path);
          if (!point) return null;
          const isCursor = !complete && path === cursorPath;
          const side = path.slice(-1) as PlantSide | '';
          const label =
            slot.kind === 'hole'
              ? 'hole'
              : slot.kind === 'null'
                ? 'null'
                : slot.value === null
                  ? 'node awaiting its value'
                  : `${slot.value}`;
          return (
            <g
              key={path}
              // A tap on the cursor slot is the plant key, through the same
              // rules the keyboard uses — so a stray tap can never skip a step.
              role={isCursor ? 'button' : undefined}
              tabIndex={isCursor ? 0 : -1}
              className={cn('dojo-svg-action', isCursor && 'cursor-pointer')}
              data-dojo-state={isSettled(slot) ? 'settled' : isCursor ? 'root' : 'member'}
              aria-label={`${label}${side ? `, ${side === 'L' ? 'left' : 'right'} child` : ', root'}${isCursor ? ', cursor' : ''}`}
              onClick={() => {
                if (isCursor) handleKey('t');
              }}
              onKeyDown={(event) => {
                if (!isCursor || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                event.stopPropagation();
                handleKey('t');
              }}
            >
              {isCursor ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={NODE_R + 6}
                  className="plant-board__cursor"
                  fill="none"
                  strokeDasharray="4 3"
                />
              ) : null}
              {slot.kind === 'hole' ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={HOLE_R}
                  className="plant-board__hole"
                  strokeDasharray="3 3"
                />
              ) : slot.kind === 'null' ? (
                <>
                  <circle cx={point.x} cy={point.y} r={NULL_R} className="plant-board__null" />
                  <text
                    x={point.x}
                    y={point.y + 1}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="plant-board__null-mark"
                  >
                    ø
                  </text>
                </>
              ) : (
                <>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={NODE_R}
                    className={cn(
                      'dojo-svg-action__shape plant-board__node transition-all duration-300',
                      slot.value === null && 'plant-board__node--pending',
                      isCursor && 'plant-board__node--cursor',
                    )}
                  />
                  <text
                    x={point.x}
                    y={point.y + 1}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="dojo-svg-action__label plant-board__value tabular-nums"
                  >
                    {slot.value === null ? '?' : slot.value}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
});
