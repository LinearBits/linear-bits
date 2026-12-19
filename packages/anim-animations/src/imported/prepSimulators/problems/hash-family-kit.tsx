import { useId, type CSSProperties, type ReactNode } from 'react';
import { Hopper } from './array-canvas';
import './hash-family-kit.css';

/**
 * Shared pieces for the hash-map family boards (Two Sum, Top K, Subarray Sum,
 * frequency tables, path sums, LCA, first unique). One colour grammar:
 * gold = the cursor, sky = the key being looked up, violet = remembered / on
 * the path, mint = match, coral = miss. Pieces fade between states; entries
 * that leave a map fade out for one frame instead of vanishing.
 */

export type Tone = 'now' | 'look' | 'mem' | 'good' | 'bad' | 'dim' | 'pick';

const cls = (base: string, tone: string | undefined | false | null) =>
  tone ? `${base} is-${tone}` : base;

type Pair<K, V> = readonly [K, V];

export interface MapDiff<K> {
  added: Set<K>;
  was: Map<K, unknown>;
  gone: Pair<K, unknown>[];
}

/** Recorded frames copy arrays fresh each step, so compare those by content. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A React key for a rendered value; elements get none rather than "[object Object]". */
function keyOf(value: ReactNode): string | undefined {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/** What changed in a key → value map since the previous timeline frame. */
export function diffMap<K, V>(
  cur: readonly Pair<K, V>[],
  prev: readonly Pair<K, V>[] | null | undefined,
): MapDiff<K> {
  const added = new Set<K>();
  const was = new Map<K, unknown>();
  const gone: Pair<K, unknown>[] = [];
  if (!prev) return { added, was, gone };
  const before = new Map(prev);
  const now = new Map(cur);
  for (const [k, v] of cur) {
    if (!before.has(k)) added.add(k);
    else if (!sameValue(before.get(k), v)) was.set(k, before.get(k));
  }
  for (const [k, v] of prev) if (!now.has(k)) gone.push([k, v]);
  return { added, was, gone };
}

/* ── Map shelf ──────────────────────────────────────────────────────────── */

export type TileTone = 'new' | 'bump' | 'look' | 'hit' | 'miss' | 'dim' | 'pick';

export interface ShelfTile {
  id: string;
  k: ReactNode;
  v: ReactNode;
  tone?: TileTone | undefined;
  /** The value this frame replaced: drawn struck through beside the new one. */
  was?: ReactNode;
  /** Small tally dots under the value (frequency maps). */
  pips?: number | undefined;
  tag?: string | undefined;
}

export interface ShelfProbe {
  k: ReactNode;
  state: 'ask' | 'hit' | 'miss' | 'warn';
  note?: string;
}

export function MapShelf({
  label,
  kv,
  tiles,
  gone = [],
  probe,
  empty = 'empty',
  vertical = false,
  limit,
  goneFirst = false,
}: {
  label: string;
  kv?: string;
  tiles: readonly ShelfTile[];
  gone?: readonly ShelfTile[];
  probe?: ShelfProbe | null;
  empty?: string;
  vertical?: boolean;
  /** Show at most this many tiles (lit ones first, then in map order) and a "+N" chip. */
  limit?: number;
  /** Draw departing tiles before the live ones (a stack listed top first). */
  goneFirst?: boolean;
}) {
  const shown = limit !== undefined && tiles.length > limit ? keepLit(tiles, limit) : tiles;
  const hidden = tiles.length - shown.length;
  const leaving = gone.map((tile) => (
    <i key={`gone:${tile.id}`} className="hk-tile is-gone" aria-hidden="true">
      <b>{tile.k}</b>
      <span className="hk-arrow">→</span>
      <strong>{tile.v}</strong>
    </i>
  ));
  return (
    <div className={`hk-shelf${vertical ? ' is-vertical' : ''}`} aria-label={label}>
      <header>
        <em>{label}</em>
        {kv ? <small>{kv}</small> : null}
      </header>
      <div className="hk-tiles">
        {probe ? (
          <i
            key={`probe:${probe.state}:${keyOf(probe.k) ?? ''}`}
            className={cls('hk-probe', probe.state)}
          >
            <b>
              {probe.state === 'ask'
                ? '?'
                : probe.state === 'hit'
                  ? '✓'
                  : probe.state === 'miss'
                    ? '✗'
                    : '!'}
            </b>
            <strong>{probe.k}</strong>
            {probe.note ? <small>{probe.note}</small> : null}
          </i>
        ) : null}
        {tiles.length === 0 && gone.length === 0 ? <span className="hk-empty">{empty}</span> : null}
        {goneFirst ? leaving : null}
        {shown.map((tile) => (
          <i key={tile.id} className={cls('hk-tile', tile.tone)}>
            <b>{tile.k}</b>
            <span className="hk-arrow" aria-hidden="true">
              →
            </span>
            {tile.was != null ? (
              <s key={`was:${keyOf(tile.was) ?? ''}:${keyOf(tile.v) ?? ''}`} className="hk-was">
                {tile.was}
              </s>
            ) : null}
            <strong key={keyOf(tile.v)}>{tile.v}</strong>
            {tile.pips ? (
              <span className="hk-pips" aria-hidden="true">
                {Array.from({ length: Math.min(tile.pips, 8) }, (_, n) => (
                  <i
                    key={n}
                    className={tile.tone === 'bump' && n === tile.pips! - 1 ? 'is-new' : undefined}
                  />
                ))}
              </span>
            ) : null}
            {tile.tag ? <small className="hk-tag">{tile.tag}</small> : null}
          </i>
        ))}
        {goneFirst ? null : leaving}
        {hidden > 0 ? <span className="hk-more">+{hidden}</span> : null}
      </div>
    </div>
  );
}

const LIT: ReadonlySet<TileTone> = new Set(['new', 'bump', 'look', 'hit', 'miss']);

/** Tiles this step is about stay first; the rest fill up to `limit` in map order. */
function keepLit(tiles: readonly ShelfTile[], limit: number): ShelfTile[] {
  const keep = new Set<string>();
  for (const tile of tiles) {
    if (keep.size >= limit) break;
    if (tile.tone && LIT.has(tile.tone)) keep.add(tile.id);
  }
  for (const tile of tiles) {
    if (keep.size >= limit) break;
    keep.add(tile.id);
  }
  return tiles.filter((tile) => keep.has(tile.id));
}

/* ── Array row ──────────────────────────────────────────────────────────── */

export interface RowCell {
  value: ReactNode;
  tone?: Tone | '' | undefined;
  /** Replaces the small index above the value (a year, an id, a time). */
  index?: ReactNode;
  /** A second line under the value (a running sum, a remainder, a count). */
  sub?: ReactNode;
  subTone?: Tone | '' | undefined;
}

export interface RowSpan {
  l: number;
  r: number;
  tone: 'good' | 'look' | 'mem' | 'bad';
  label?: string;
}

export interface RowLink {
  from: number;
  to: number;
  tone: 'good' | 'look' | 'mem' | 'bad' | 'now';
  label?: string;
}

export interface RowPointer {
  at: number | null;
  label: string;
  tone?: 'accent' | 'good' | 'bad';
  side?: 'left' | 'right';
}

/**
 * Equal-width cells, so spans and links can be placed with plain CSS math
 * (no measuring) and stay glued to their cells at any board width.
 */
export function HashRow({
  cells,
  pointers = [],
  spans = [],
  links = [],
  linkGutter = false,
  label,
}: {
  cells: readonly RowCell[];
  pointers?: readonly RowPointer[];
  spans?: readonly RowSpan[];
  links?: readonly RowLink[];
  linkGutter?: boolean;
  /** A lane name to the left of the row, for boards that stack two arrays. */
  label?: string;
}) {
  const row = (
    <HashTrack
      cells={cells}
      pointers={pointers}
      spans={spans}
      links={links}
      linkGutter={linkGutter}
    />
  );
  if (!label) return row;
  return (
    <div className="hk-lane">
      <em>{label}</em>
      {row}
    </div>
  );
}

function HashTrack({
  cells,
  pointers,
  spans,
  links,
  linkGutter,
}: {
  cells: readonly RowCell[];
  pointers: readonly RowPointer[];
  spans: readonly RowSpan[];
  links: readonly RowLink[];
  linkGutter: boolean;
}) {
  const n = Math.max(cells.length, 1);
  return (
    <div
      className={`ac-track hk-track${linkGutter ? ' has-gutter' : ''}`}
      style={{ ['--n' as string]: n }}
    >
      <div className="ac-cells hk-cells" style={{ ['--n' as string]: n }}>
        {cells.map((cell, index) => (
          <div key={index} className={cls('ac-cell hk-cell', cell.tone)}>
            <span>{cell.index ?? index}</span>
            <strong>{cell.value}</strong>
            {cell.sub !== undefined ? (
              <em key={`sub:${keyOf(cell.sub) ?? ''}`} className={cls('hk-sub', cell.subTone)}>
                {cell.sub}
              </em>
            ) : null}
          </div>
        ))}
      </div>
      {spans.map((span) => (
        <span
          key={`span:${span.l}:${span.r}:${span.tone}`}
          className={cls('hk-span', span.tone)}
          style={{ ['--l' as string]: span.l, ['--r' as string]: span.r } as CSSProperties}
        >
          {span.label ? <b>{span.label}</b> : null}
        </span>
      ))}
      {links.map((link) => {
        const a = Math.min(link.from, link.to);
        const b = Math.max(link.from, link.to);
        if (a === b) return null;
        return (
          <span
            key={`link:${link.from}:${link.to}:${link.tone}`}
            className={`${cls('hk-link', link.tone)}${link.from > link.to ? ' is-back' : ''}`}
            style={{ ['--a' as string]: a, ['--b' as string]: b } as CSSProperties}
          >
            {link.label ? <b>{link.label}</b> : null}
          </span>
        );
      })}
      {pointers.map((pointer) => (
        <Hopper
          key={pointer.label}
          at={pointer.at}
          label={pointer.label}
          {...(pointer.tone ? { tone: pointer.tone } : {})}
          {...(pointer.side ? { side: pointer.side } : {})}
        />
      ))}
    </div>
  );
}

/* ── Tree ───────────────────────────────────────────────────────────────── */

/** `trail` is a second walker's footprint (sky), beside `path` (violet). */
export type NodeTone = 'idle' | 'path' | 'trail' | 'now' | 'done' | 'good' | 'look' | 'bad';
export type EdgeTone = 'idle' | 'path' | 'look' | 'live' | 'good' | 'done';

export interface NodeLook {
  tone: NodeTone;
  badge?: string | undefined;
  badgeTone?: Tone | undefined;
  tag?: string | undefined;
  ring?: 'target' | 'answer' | undefined;
}

export interface TreeLooks {
  node: (i: number) => NodeLook;
  /** Tone of the edge from a node's parent down to child index `c`. */
  edge: (c: number) => EdgeTone;
}

export interface TreeBubble {
  from: number;
  to: number;
  label: string;
  tone: 'good' | 'dim' | 'now' | 'look';
}

const depthOf = (i: number) => Math.floor(Math.log2(i + 1));
const R = 19;
const GAP_X = 50;
const GAP_Y = 70;
const PAD_X = 30;
const PAD_TOP = 30;
const PAD_BOTTOM = 36;

function layout(tree: readonly (number | string | null)[]) {
  const n = tree.length;
  const xIndex = new Array<number>(n).fill(-1);
  let counter = 0;
  const walk = (i: number) => {
    if (i >= n || tree[i] == null) return;
    walk(2 * i + 1);
    xIndex[i] = counter++;
    walk(2 * i + 2);
  };
  walk(0);
  let maxDepth = 0;
  for (let i = 0; i < n; i++) if (tree[i] != null) maxDepth = Math.max(maxDepth, depthOf(i));
  const width = Math.max(0, counter - 1) * GAP_X + PAD_X * 2;
  const height = maxDepth * GAP_Y + PAD_TOP + PAD_BOTTOM;
  const xy = (i: number): [number, number] => [
    PAD_X + Math.max(0, xIndex[i] ?? 0) * GAP_X,
    PAD_TOP + depthOf(i) * GAP_Y,
  ];
  return { width, height, xy };
}

const hot = (tone: EdgeTone) => tone !== 'idle';

export function HashTree({
  tree,
  looks,
  previous,
  bubble,
}: {
  tree: readonly (number | string | null)[];
  looks: TreeLooks;
  /** The same looks for the previous frame, so lit edges and badges fade out. */
  previous?: TreeLooks | null;
  bubble?: TreeBubble | null;
}) {
  const uid = useId().replace(/:/g, '');
  const { width, height, xy } = layout(tree);
  const present: number[] = [];
  for (let i = 0; i < tree.length; i++) if (tree[i] != null) present.push(i);
  const children = present.filter((i) => i > 0 && tree[(i - 1) >> 1] != null);

  const line = (c: number, reverse = false) => {
    const [x1, y1] = xy((c - 1) >> 1);
    const [x2, y2] = xy(c);
    // Stop the stroke at each disc's rim so a coloured edge never paints over a node.
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = (dx / len) * (R + 2);
    const uy = (dy / len) * (R + 2);
    const a = { x: x1 + ux, y: y1 + uy };
    const b = { x: x2 - ux, y: y2 - uy };
    return reverse
      ? { x1: b.x, y1: b.y, x2: a.x, y2: a.y }
      : { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };

  const bubbleXY = bubble ? { from: xy(bubble.from), to: xy(bubble.to) } : null;

  return (
    <svg
      className="hk-tree"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="tree"
      style={{ ['--tree-w' as string]: `${width}px`, ['--tree-h' as string]: `${height}px` }}
    >
      <defs>
        <radialGradient id={`${uid}-gloss`} cx="34%" cy="28%" r="78%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="hk-edges">
        {children.map((c) => (
          <line key={`base:${c}`} className="hk-edge" {...line(c)} />
        ))}
        {children.map((c) => {
          const tone = looks.edge(c);
          const before = previous?.edge(c) ?? 'idle';
          // Keyed by child: an edge stays mounted while it changes colour, so it
          // only draws in on the frame it first lights up.
          const base = tone === 'good' && before !== 'idle' && before !== 'good' ? before : tone;
          if (hot(tone)) {
            return (
              <line
                key={`hot:${c}`}
                className={`hk-edge-hot is-${base}`}
                pathLength={1}
                {...line(c)}
              />
            );
          }
          if (hot(before)) {
            return (
              <line
                key={`leave:${c}`}
                className={`hk-edge-hot is-${before} is-leaving`}
                pathLength={1}
                {...line(c, true)}
              />
            );
          }
          return null;
        })}
        {children.map((c) => {
          // A match draws mint over an already-lit edge, and fades when it ends.
          const tone = looks.edge(c);
          const before = previous?.edge(c) ?? 'idle';
          if (tone === 'good' && before !== 'idle' && before !== 'good') {
            return (
              <line key={`good:${c}`} className="hk-edge-hot is-good" pathLength={1} {...line(c)} />
            );
          }
          if (tone !== 'good' && before === 'good' && hot(tone)) {
            return (
              <line
                key={`good-leave:${c}`}
                className="hk-edge-hot is-good is-leaving"
                pathLength={1}
                {...line(c, true)}
              />
            );
          }
          return null;
        })}
      </g>
      <g className="hk-nodes">
        {present.map((i) => {
          const look = looks.node(i);
          const was = previous?.node(i);
          const [x, y] = xy(i);
          const badge = look.badge ?? (was?.badge ? was.badge : undefined);
          const badgeLeaving = !look.badge && !!was?.badge;
          const badgeW = badge ? Math.max(30, badge.length * 7 + 14) : 0;
          const tagW = look.tag ? Math.max(16, look.tag.length * 7 + 9) : 0;
          return (
            <g key={i} className={`hk-node is-${look.tone}`} transform={`translate(${x} ${y})`}>
              <circle className="hk-halo" r={R + 8} />
              <circle className="hk-disc" r={R} />
              <circle className="hk-gloss" r={R - 1} fill={`url(#${uid}-gloss)`} />
              {look.ring ? (
                <circle
                  key={`ring:${look.ring}`}
                  className={`hk-ring is-${look.ring}`}
                  r={R + 4.5}
                />
              ) : null}
              {look.ring === 'answer' ? (
                <circle className="hk-ring is-answer is-outer" r={R + 9} />
              ) : null}
              <text className="hk-val" y={4.6}>
                {tree[i]}
              </text>
              {look.tag ? (
                <g className="hk-tag" transform={`translate(${R - 3} ${-R - 2})`}>
                  <rect x={-tagW / 2} y={-8} width={tagW} height={15} rx={7.5} />
                  <text y={3.4}>{look.tag}</text>
                </g>
              ) : null}
              {badge ? (
                <g transform={`translate(0 ${R + 13})`}>
                  <g
                    key={`badge:${badge}:${badgeLeaving ? 'out' : 'in'}`}
                    className={`hk-badge${badgeLeaving ? ' is-leaving' : ''}${look.badgeTone ? ` is-${look.badgeTone}` : ''}`}
                  >
                    <rect x={-badgeW / 2} y={-8} width={badgeW} height={16} rx={8} />
                    <text y={3.8}>{badge}</text>
                  </g>
                </g>
              ) : null}
            </g>
          );
        })}
      </g>
      {bubble && bubbleXY ? (
        <g
          key={`bubble:${bubble.from}:${bubble.to}:${bubble.label}`}
          className={`hk-bubble is-${bubble.tone}`}
          style={
            {
              ['--fx' as string]: `${bubbleXY.from[0]}px`,
              ['--fy' as string]: `${bubbleXY.from[1] - R - 12}px`,
              ['--tx' as string]: `${(bubbleXY.from[0] + bubbleXY.to[0]) / 2}px`,
              ['--ty' as string]: `${(bubbleXY.from[1] + bubbleXY.to[1]) / 2 - 4}px`,
            } as CSSProperties
          }
        >
          <rect
            x={-(bubble.label.length * 7 + 16) / 2}
            y={-9.5}
            width={bubble.label.length * 7 + 16}
            height={19}
            rx={9.5}
          />
          <text y={4}>{bubble.label}</text>
        </g>
      ) : null}
    </svg>
  );
}

/** Root → node index chain for a level-order tree. */
export function ancestry(i: number): number[] {
  const chain: number[] = [];
  for (let at = i; at >= 0; at = at === 0 ? -1 : (at - 1) >> 1) chain.unshift(at);
  return chain;
}

/** Pre-order position of every present node, for "already finished" tests. */
export function preorder(tree: readonly (number | string | null)[]): Map<number, number> {
  const order = new Map<number, number>();
  const walk = (i: number) => {
    if (i >= tree.length || tree[i] == null) return;
    order.set(i, order.size);
    walk(2 * i + 1);
    walk(2 * i + 2);
  };
  walk(0);
  return order;
}

/* ── Buckets (count → values) ───────────────────────────────────────────── */

export interface Bucket {
  count: number;
  values: readonly { v: ReactNode; id: string; tone?: TileTone | undefined }[];
  tone?: 'now' | 'look' | 'done' | undefined;
}

export function BucketRow({ label, buckets }: { label: string; buckets: readonly Bucket[] }) {
  return (
    <div className="hk-buckets" aria-label={label}>
      <em>{label}</em>
      <div className="hk-bucket-list">
        {buckets.length === 0 ? <span className="hk-empty">none yet</span> : null}
        {buckets.map((bucket) => (
          <div key={bucket.count} className={cls('hk-bucket', bucket.tone)}>
            <small>×{bucket.count}</small>
            <div>
              {bucket.values.map((value) => (
                <i key={value.id} className={cls('hk-chip', value.tone)}>
                  {value.v}
                </i>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ListChip {
  id: string;
  v: ReactNode;
  tone?: TileTone | undefined;
}

/** A labelled run of result chips (collected answers, kept ids, a ranked list). */
export function ChipList({
  label,
  items,
  empty = 'none yet',
}: {
  label: string;
  items: readonly ListChip[];
  empty?: string;
}) {
  return (
    <div className="hk-buckets hk-chiplist" aria-label={label}>
      <em>{label}</em>
      <div className="hk-bucket-list">
        {items.length === 0 ? <span className="hk-empty">{empty}</span> : null}
        {items.map((item) => (
          <i key={item.id} className={cls('hk-chip', item.tone)}>
            {item.v}
          </i>
        ))}
      </div>
    </div>
  );
}

export function TreeSplit({ tree, side }: { tree: ReactNode; side: ReactNode }) {
  return (
    <div className="hk-split">
      <div className="hk-tree-wrap">{tree}</div>
      <div className="hk-side">{side}</div>
    </div>
  );
}

export {
  KVMap,
  type KVSpec,
  OutputPill,
  type OutputItem,
  Pane,
  TokenRow,
  type TokenSpec,
} from './design-family-kit';
