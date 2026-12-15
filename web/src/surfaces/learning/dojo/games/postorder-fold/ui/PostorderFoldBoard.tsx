import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import {
  depthOf,
  flaggedChild,
  isAdded,
  leafRounds,
  ledgerTotal,
  realChildren,
  type FoldNode,
} from '../engine/fold';
import { MODE_LABEL, slotKey, slotName, useFoldBoard } from '../PostorderFoldGameProvider';

const NODE_R = 17;
const GAP_X = 56;
const GAP_Y = 66;
const PAD = 34;

interface Point {
  x: number;
  y: number;
}

/**
 * Binary trees sit on their inorder column so a lone right child hangs right of
 * its parent; N-ary trees centre each parent over the span of its children.
 */
function layout(nodes: readonly FoldNode[], binary: boolean) {
  const column = new Map<number, number>();
  let next = 0;
  const place = (index: number): void => {
    const node = nodes[index]!;
    if (binary) {
      const [left, right] = node.children;
      if (left !== null && left !== undefined) place(left);
      column.set(index, next);
      next += 1;
      if (right !== null && right !== undefined) place(right);
      return;
    }
    const real = realChildren(node);
    if (real.length === 0) {
      column.set(index, next);
      next += 1;
      return;
    }
    real.forEach(({ child }) => place(child));
    const spread = real.map(({ child }) => column.get(child) ?? 0);
    column.set(index, (Math.min(...spread) + Math.max(...spread)) / 2);
  };
  if (nodes.length) place(0);
  const points: Point[] = nodes.map((_, index) => ({
    x: PAD + (column.get(index) ?? 0) * GAP_X,
    y: PAD + depthOf(nodes, index) * GAP_Y,
  }));
  const width = PAD * 2 + Math.max(0, next - 1) * GAP_X;
  const height = PAD * 2 + Math.max(0, ...points.map((point) => point.y - PAD));
  return { points, width, height };
}

export const PostorderFoldBoard = memo(function PostorderFoldBoard() {
  const { level, state, pending, sides, complete, handleKey } = useFoldBoard();
  const binary = level.arity === 'binary';
  const { points, width, height } = useMemo(
    () => layout(level.nodes, binary),
    [level.nodes, binary],
  );
  const cursorNode = level.nodes[state.cursor]!;
  const real = realChildren(cursorNode);
  const leaf = real.length === 0;
  const [l, r] = sides;
  const stackDepth = depthOf(level.nodes, state.cursor) + 1;
  const rounds = level.mode === 'leaves' ? leafRounds(state.returned) : [];
  // Rung-five boards run 12–13 columns wide; every label grows with the viewBox
  // so it stays legible once the whole tree is squeezed onto a phone — the
  // node's own value included, so it stays the largest text at every width. At
  // the base width nothing is overridden and the stylesheet's sizes stand.
  const fontScale = Math.max(1, width / 480);
  const scaled = (rem: number) =>
    fontScale > 1 ? { fontSize: `${(rem * fontScale).toFixed(3)}rem` } : undefined;
  const smallFont = scaled(0.625);
  const valueFont = scaled(0.875);
  // With a −1 home the node is settled by the flag: d and the naming keys are
  // both refused, so no node may advertise itself as the next call. Same where
  // a diameter bend still owes its bump, or a balance node is already lopsided.
  const flagHome = level.mode === 'balanced' ? flaggedChild(level, state) : null;
  const nameBlocked =
    flagHome !== null ||
    (pending === null &&
      ((level.mode === 'balanced' && Math.abs(l - r) > 1) ||
        (level.mode === 'diameter' && l + r > state.best)));

  const stamp = (value: number): string => {
    if (level.mode === 'leaves') return `r${value}`;
    if (level.mode === 'balanced' && value === -1) return '−1';
    return String(value);
  };

  return (
    <div
      data-dojo-shake
      className="fold-board"
      role="group"
      aria-label={`Postorder fold for ${MODE_LABEL[level.mode]} over ${countLabel(level.nodes.length, 'node')}`}
    >
      <p className="fold-board__head">
        <span className="fold-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="fold-board__stack">
          {complete ? 'every call returned' : `${countLabel(stackDepth, 'call')} on the stack`}
        </span>
        {level.mode === 'diameter' ? (
          <span className="fold-board__best">best {state.best}</span>
        ) : null}
      </p>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="fold-board__svg w-full min-w-0 max-w-[46rem] max-h-[46vh] select-none"
        aria-hidden={false}
        role="group"
        aria-label="The tree"
      >
        {level.nodes.map((node, index) =>
          node.children.map((child, slot) => {
            if (child === null) return null;
            const from = points[index]!;
            const to = points[child]!;
            const settled = state.returned[child] !== null;
            return (
              <line
                key={`${index}-${slot}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={cn('fold-board__edge', settled && 'fold-board__edge--returned')}
                strokeLinecap="round"
              />
            );
          }),
        )}
        {level.nodes.map((node, index) => {
          const point = points[index]!;
          const returned = state.returned[index] ?? null;
          const isCursor = index === state.cursor && !complete;
          const isPending = flagHome === null && pending !== null && pending.child === index;
          const onStack =
            !complete &&
            !isCursor &&
            returned === null &&
            isAncestor(level.nodes, index, state.cursor);
          const isChildOfCursor = !complete && real.some(({ child }) => child === index);
          const slot = isChildOfCursor ? cursorNode.children.indexOf(index) : -1;
          // A tap on the child the cursor owes is the call into it; a tap on a
          // returned child of the cursor names it (pulls its term, in a sum).
          // Anything else is ignored so a stray tap can never skip the postorder.
          const nameable =
            isChildOfCursor &&
            returned !== null &&
            !nameBlocked &&
            !(level.mode === 'sum' && isAdded(state, state.cursor, slot));
          const actionable = isPending || nameable;
          const act = (): void => {
            if (isPending) handleKey('d');
            else if (nameable) handleKey(slotKey(level, slot));
          };
          return (
            <g
              key={index}
              role={actionable ? 'button' : undefined}
              tabIndex={actionable ? 0 : -1}
              onClick={act}
              onKeyDown={(event) => {
                if (!actionable || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                event.stopPropagation();
                act();
              }}
              className={cn('dojo-svg-action', actionable && 'cursor-pointer')}
              data-dojo-state={returned !== null ? 'settled' : isCursor ? 'root' : 'member'}
              aria-label={`${node.value}${returned !== null ? `, returned ${stamp(returned)}` : ''}${isCursor ? ', the live call' : ''}${isPending ? ', next call' : nameable ? `, name it with ${slotKey(level, slot)}` : ''}${onStack ? ', waiting' : ''}`}
            >
              {actionable ? (
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={NODE_R + 7}
                  className="fold-board__next"
                  fill="none"
                  strokeDasharray="4 3"
                />
              ) : null}
              <circle
                cx={point.x}
                cy={point.y}
                r={NODE_R}
                className={cn(
                  'dojo-svg-action__shape fold-board__node transition-all duration-300',
                  returned !== null && 'fold-board__node--returned',
                  level.mode === 'balanced' && returned === -1 && 'fold-board__node--flag',
                  onStack && 'fold-board__node--stack',
                  isCursor && 'fold-board__node--cursor',
                )}
              />
              <text
                x={point.x}
                y={point.y + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                style={valueFont}
                className="dojo-svg-action__label fold-board__value tabular-nums"
              >
                {node.value}
              </text>
              {returned !== null ? (
                <text
                  x={point.x + NODE_R + 3}
                  y={point.y - NODE_R + 3}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  style={smallFont}
                  className={cn(
                    'fold-board__stamp tabular-nums',
                    level.mode === 'balanced' && returned === -1 && 'fold-board__stamp--flag',
                  )}
                >
                  {stamp(returned)}
                </text>
              ) : null}
              {isChildOfCursor && slot >= 0 ? (
                <text
                  x={point.x + NODE_R + 3}
                  y={point.y + NODE_R - 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  style={smallFont}
                  className="fold-board__key"
                >
                  {slotKey(level, slot)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>

      {!complete ? (
        <div className="fold-board__ledger" role="group" aria-label="The live call">
          <p className="fold-board__ledger-label">
            at {cursorNode.value} ·{' '}
            {leaf
              ? 'a leaf — the base case'
              : level.mode === 'sum'
                ? `ledger reads ${ledgerTotal(level, state, state.cursor)}`
                : level.mode === 'diameter'
                  ? `L + R = ${l + r} against best ${state.best}`
                  : level.mode === 'balanced'
                    ? `|L − R| = ${Math.abs(l - r)}`
                    : 'the children report'}
          </p>
          <div className="fold-board__terms">
            {cursorNode.children.map((child, slot) => {
              const key = slotKey(level, slot);
              if (child === null) {
                return (
                  <span key={slot} className="fold-term fold-term--nil">
                    <span className="fold-term__key">{key}</span>
                    nil{level.mode === 'sum' || level.mode === 'leaves' ? '' : ' → 0'}
                  </span>
                );
              }
              const value = state.returned[child] ?? null;
              const added = level.mode === 'sum' && isAdded(state, state.cursor, slot);
              return (
                <span
                  key={slot}
                  className={cn(
                    'fold-term',
                    value === null && 'fold-term--open',
                    added && 'fold-term--added',
                  )}
                  aria-label={`${slotName(level, slot)}: ${value === null ? 'not returned' : `returned ${stamp(value)}`}${added ? ', in the ledger' : ''}`}
                >
                  <span className="fold-term__key">{key}</span>
                  {value === null ? 'open' : stamp(value)}
                  {added ? ' ✓' : ''}
                </span>
              );
            })}
            {leaf ? (
              <span className="fold-board__empty">no children — ↵ returns the base</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {level.mode === 'leaves' ? (
        <div className="fold-board__rounds" role="list" aria-label="Rounds of leaves">
          {rounds.length === 0 ? (
            <span className="fold-board__empty">no round settled yet</span>
          ) : (
            rounds.map((members, round) => (
              <span key={round} role="listitem" className="fold-round">
                <span className="fold-round__label">round {round}</span>
                {members.map((index) => level.nodes[index]!.value).join(', ')}
              </span>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
});

function isAncestor(nodes: readonly FoldNode[], index: number, of: number): boolean {
  let cursor = of;
  for (let guard = 0; guard < nodes.length; guard += 1) {
    const parent = nodes.findIndex((node) => node.children.includes(cursor));
    if (parent === -1) return false;
    if (parent === index) return true;
    cursor = parent;
  }
  return false;
}
