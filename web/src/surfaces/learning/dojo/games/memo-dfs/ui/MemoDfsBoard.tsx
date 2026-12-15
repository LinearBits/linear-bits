import { memo, useId, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { memoLabel, topoOrder, type VaultLevel, type VaultShape } from '../engine/vault';
import { colourName, useVaultBoard } from '../MemoDfsGameProvider';

/**
 * Floor dimensions: a four-node board and a twelve-node lattice draw into the
 * same box, so a small level never balloons to fill the stage. Nodes carry a
 * normalised (x, y) from the engine; the shape only picks the box and radius.
 */
const FRAME: Record<VaultShape, { w: number; h: number; r: number; pad: number }> = {
  ring: { w: 336, h: 300, r: 20, pad: 30 },
  grid: { w: 336, h: 240, r: 20, pad: 34 },
  chain: { w: 400, h: 190, r: 18, pad: 34 },
  lattice: { w: 460, h: 280, r: 16, pad: 26 },
};

interface Point {
  x: number;
  y: number;
}

interface DrawnEdge {
  key: string;
  from: number;
  slot: number;
  to: number;
  d: string;
}

function place(level: VaultLevel): Point[] {
  const frame = FRAME[level.shape];
  return level.nodes.map((node) => ({
    x: frame.pad + node.x * (frame.w - 2 * frame.pad),
    y: frame.pad + node.y * (frame.h - 2 * frame.pad),
  }));
}

/**
 * One path per out-edge slot. An edge with a twin running the other way (or a
 * repeat of the same slot target) bows off the straight line so both arrows
 * read; a chain's long pointers arc over the nodes between them; a self
 * pointer loops above its node.
 */
function drawEdges(level: VaultLevel, points: Point[]): DrawnEdge[] {
  const frame = FRAME[level.shape];
  const has = new Set<string>();
  level.edges.forEach((list, from) => list.forEach((to) => has.add(`${from}>${to}`)));
  const drawn: DrawnEdge[] = [];
  level.edges.forEach((list, from) => {
    const seen = new Map<number, number>();
    list.forEach((to, slot) => {
      const repeat = seen.get(to) ?? 0;
      seen.set(to, repeat + 1);
      const a = points[from]!;
      const b = points[to]!;
      const key = `${from}-${slot}`;
      if (from === to) {
        const r = frame.r;
        drawn.push({
          key,
          from,
          slot,
          to,
          d: `M ${a.x - 7} ${a.y - r + 2} C ${a.x - 26} ${a.y - r - 30}, ${a.x + 26} ${a.y - r - 30}, ${a.x + 7} ${a.y - r + 2}`,
        });
        return;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const twin = has.has(`${to}>${from}`);
      const span = level.shape === 'chain' ? Math.abs(to - from) : 1;
      let bow = 0;
      if (twin) bow = 14;
      if (span > 1) bow = 16 + 10 * span;
      bow += repeat * 14;
      const shift = twin ? 4 : 0;
      const sx = a.x + ux * frame.r + px * shift;
      const sy = a.y + uy * frame.r + py * shift;
      const ex = b.x - ux * (frame.r + 4) + px * shift;
      const ey = b.y - uy * (frame.r + 4) + py * shift;
      if (bow === 0) {
        drawn.push({ key, from, slot, to, d: `M ${sx} ${sy} L ${ex} ${ey}` });
        return;
      }
      const mx = (a.x + b.x) / 2 + px * bow;
      const my = (a.y + b.y) / 2 + py * bow;
      drawn.push({ key, from, slot, to, d: `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}` });
    });
  });
  return drawn;
}

function StackColumn() {
  const { level, state, edge, complete, settled } = useVaultBoard();
  const frames = [...state.stack].reverse();
  return (
    <section className="vault-board__stack" aria-label="Call stack, top frame first">
      <p className="vault-board__side-title">call stack</p>
      {frames.length === 0 ? (
        <span className="vault-board__empty">{complete ? 'unwound' : 'empty'}</span>
      ) : (
        <div className="vault-board__frames" role="list" aria-label="Open frames, top first">
          {frames.map((frame, index) => {
            const node = level.nodes[frame.node]!;
            const total = level.edges[frame.node]!.length;
            const top = index === 0;
            return (
              <div
                key={`${frame.node}-${frames.length - index}`}
                role="listitem"
                className={cn('vault-board__frame', top && 'vault-board__frame--top')}
                aria-current={top ? 'true' : undefined}
              >
                <span className="vault-board__frame-node">{node.label}</span>
                <span className="vault-board__frame-meta">
                  edge {Math.min(frame.cursor + 1, total)}/{total}
                  {level.mode === 'longest' ? ` · best ${frame.best}` : ''}
                  {level.mode === 'match' && frame.known ? ' · yes' : ''}
                  {level.mode === 'clone' && !frame.stamped ? ' · no copy yet' : ''}
                </span>
                {top && edge && !complete && !settled ? (
                  <span className="vault-board__frame-next">
                    → {level.nodes[edge.target]!.label}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function VaultRow() {
  const { level, state } = useVaultBoard();
  // Cycle mode stamps nothing at all, so the panel lists what the colours prove
  // instead of an always-empty vault.
  const stamped =
    level.mode === 'cycle'
      ? level.nodes
          .map((node, index) => ({ node, index, value: null as number | null }))
          .filter((entry) => state.colour[entry.index] === 2)
      : level.nodes
          .map((node, index) => ({ node, index, value: state.memo[index] ?? null }))
          .filter((entry) => entry.value !== null);
  const order = level.mode === 'topo' ? topoOrder(state) : [];
  // A role="list" may only own listitem children, so the empty state is a
  // sibling of the list and the list is mounted only when it has rows.
  const empty = level.mode === 'topo' ? order.length === 0 : stamped.length === 0;
  return (
    <section
      className="vault-board__vault"
      aria-label={level.mode === 'cycle' ? 'Nodes proved loop-free' : 'Vault contents'}
    >
      <p className="vault-board__side-title">
        {level.mode === 'topo'
          ? 'finish list, read backwards'
          : level.mode === 'cycle'
            ? 'proved black'
            : 'vault'}
      </p>
      {empty ? (
        <span className="vault-board__empty">
          {level.mode === 'topo' || level.mode === 'cycle'
            ? 'no frame has returned'
            : 'nothing stamped yet'}
        </span>
      ) : (
        <div className="vault-board__cells" role="list">
          {level.mode === 'topo'
            ? order.map((node) => (
                <span
                  key={node}
                  role="listitem"
                  className="vault-board__cell vault-board__cell--stamped"
                >
                  {level.nodes[node]!.label}
                </span>
              ))
            : stamped.map((entry) => (
                <span
                  key={entry.index}
                  role="listitem"
                  className="vault-board__cell vault-board__cell--stamped"
                >
                  {entry.node.label}
                  {entry.value !== null ? (
                    <span className="vault-board__cell-value">
                      {memoLabel(level.mode, entry.value)}
                    </span>
                  ) : null}
                </span>
              ))}
        </div>
      )}
    </section>
  );
}

export const MemoDfsBoard = memo(function MemoDfsBoard() {
  const { level, state, frame, edge, root, complete, settled } = useVaultBoard();
  // React 18's useId returns colons, which are legal in an id but not in a CSS
  // or querySelector reference — the rest of the repo strips them before a
  // url(#…), so this does too.
  const markerId = useId().replace(/:/g, '');
  const points = useMemo(() => place(level), [level]);
  const edges = useMemo(() => drawEdges(level, points), [level, points]);
  const box = FRAME[level.shape];
  const topNode = frame?.node ?? null;
  // Once the OR has its yes, no edge key is legal — pointing at one would cost
  // the player an action for following the board's own arrow.
  const live = settled ? null : edge;
  const target = live?.target ?? null;
  const topSub = topNode !== null ? level.nodes[topNode]!.sub : undefined;

  return (
    <div
      data-dojo-shake
      className="vault-board"
      role="group"
      aria-label={`State graph for ${level.title}`}
    >
      <p className="vault-board__head">
        {complete ? (
          <>
            <span className="vault-board__chip">settled</span>
            <span className="vault-board__aside">
              {state.cycle ? 'loop flagged' : 'every root returned black'}
            </span>
          </>
        ) : frame === null ? (
          <>
            <span className="vault-board__chip">stack empty</span>
            <span className="vault-board__aside">
              {root === null ? 'no root left' : `n opens ${level.nodes[root]!.label}`}
            </span>
          </>
        ) : (
          <>
            <span className="vault-board__chip">frame {level.nodes[topNode!]!.label}</span>
            {topSub ? <span className="vault-board__sub">{topSub}</span> : null}
            <span className="vault-board__aside">
              {!frame.stamped
                ? ' · no copy in the vault yet'
                : settled
                  ? ' · a branch already said yes — r returns'
                  : edge === null
                    ? ' · nothing left to ask'
                    : ` · next edge → ${level.nodes[edge.target]!.label}${
                        level.nodes[edge.target]!.sub ? ` (${level.nodes[edge.target]!.sub})` : ''
                      }`}
            </span>
          </>
        )}
      </p>

      <div className="vault-board__row">
        <svg
          viewBox={`0 0 ${box.w} ${box.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="vault-board__svg"
          role="img"
          aria-label={`${level.nodes.length} states, ${edges.length} edges`}
        >
          <defs>
            <marker
              id={`${markerId}-arrow`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" className="vault-board__arrow" />
            </marker>
            <marker
              id={`${markerId}-arrow-next`}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path
                d="M 0 0 L 8 4 L 0 8 z"
                className="vault-board__arrow vault-board__arrow--next"
              />
            </marker>
          </defs>
          {edges.map((drawn) => {
            const how = state.consumed[drawn.key];
            const next =
              !complete && live !== null && live.from === drawn.from && live.slot === drawn.slot;
            return (
              <path
                key={drawn.key}
                d={drawn.d}
                fill="none"
                strokeLinecap="round"
                markerEnd={`url(#${markerId}-arrow${next ? '-next' : ''})`}
                className={cn(
                  'vault-board__edge',
                  how && `vault-board__edge--${how}`,
                  next && 'vault-board__edge--next',
                )}
              />
            );
          })}
          {points.map((point, index) => {
            const node = level.nodes[index]!;
            const colour = state.colour[index]!;
            const stamp = memoLabel(level.mode, state.memo[index] ?? null);
            const small = level.shape === 'lattice';
            return (
              <g key={index}>
                <title>
                  {node.label}
                  {node.sub ? ` (${node.sub})` : ''} — {colourName(colour)}
                  {state.memo[index] !== null ? `, vault ${stamp}` : ''}
                  {node.accept ? ', accepting' : ''}
                </title>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={box.r}
                  className={cn(
                    'vault-board__node',
                    colour === 1 && 'vault-board__node--gray',
                    colour === 2 && 'vault-board__node--black',
                    node.accept && 'vault-board__node--accept',
                    !complete && index === topNode && 'vault-board__node--top',
                    !complete && index === target && 'vault-board__node--target',
                  )}
                />
                <text
                  x={point.x}
                  y={point.y - (small ? 2 : 3)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn('vault-board__label', small && 'vault-board__label--small')}
                >
                  {node.label}
                </text>
                <text
                  x={point.x}
                  y={point.y + (small ? 7 : 10)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn('vault-board__stamp', small && 'vault-board__stamp--small')}
                >
                  {stamp}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="vault-board__side">
          <StackColumn />
          <VaultRow />
        </div>
      </div>
    </div>
  );
});
