import React from 'react';
import './array-canvas.css';
import './hash-family-kit.css';
import './design-family-kit.css';

export type DkTone = 'now' | 'look' | 'mem' | 'good' | 'bad' | 'idle';

export interface DkPillSpec {
  label?: string;
  value: React.ReactNode;
  tone?: DkTone;
}

/* ============================================================================
 * 1. OpBanner: Method invocation + argument signature + live return / status
 * ========================================================================== */
export interface OpBannerProps {
  badge?: string;
  sig: React.ReactNode;
  tone?: DkTone;
  pills?: DkPillSpec[];
}

export const OpBanner: React.FC<OpBannerProps> = ({
  badge = 'OP',
  sig,
  tone = 'now',
  pills = [],
}) => (
  <div className="dk-op-banner" data-tone={tone}>
    <div className="dk-op-call">
      <span className="dk-op-badge">{badge}</span>
      <span className="dk-op-sig">{sig}</span>
    </div>
    {pills.length > 0 && (
      <div className="dk-op-meta">
        {pills.map((p, i) => (
          <span key={i} className="dk-pill" data-tone={p.tone ?? 'idle'}>
            {p.label && <span className="dk-pill__k">{p.label}</span>}
            <span>{p.value}</span>
          </span>
        ))}
      </div>
    )}
  </div>
);

/* ============================================================================
 * 2. DllSpliceTrack: Doubly-Linked List Splice Track (HEAD <-> nodes <-> TAIL)
 * ========================================================================== */
export interface DllNodeSpec {
  key: string | number;
  value: React.ReactNode;
  role?: string;
  state?: 'active' | 'hit' | 'evicted' | 'idle';
}

export interface DllSpliceTrackProps {
  headLabel?: string;
  tailLabel?: string;
  nodes: DllNodeSpec[];
  evictedNode?: DllNodeSpec | null;
  emptyText?: string;
}

export const DllSpliceTrack: React.FC<DllSpliceTrackProps> = ({
  headLabel = 'LRU',
  tailLabel = 'MRU',
  nodes,
  evictedNode,
  emptyText = 'list empty — head.next ⇄ tail',
}) => (
  <div className="dk-dll-track">
    <div className="dk-dll-sentinel">
      <span>HEAD</span>
      <span className="dk-dll-sentinel__sub">{headLabel}</span>
    </div>
    <span className="dk-dll-arrow">⇄</span>
    {nodes.length === 0 ? (
      <span className="hk-empty">{emptyText}</span>
    ) : (
      nodes.map((n, i) => (
        <React.Fragment key={`${n.key}-${i}`}>
          <div className="dk-dll-node" data-state={n.state ?? 'idle'}>
            <span className="dk-dll-node__role">
              {n.role ?? (i === 0 ? headLabel : i === nodes.length - 1 ? tailLabel : `#${i}`)}
            </span>
            <div className="dk-dll-node__kv">
              <span className="dk-dll-node__k">k:{n.key}</span>
              <span className="dk-dll-node__v">={n.value}</span>
            </div>
          </div>
          <span className="dk-dll-arrow">⇄</span>
        </React.Fragment>
      ))
    )}
    <div className="dk-dll-sentinel">
      <span>TAIL</span>
      <span className="dk-dll-sentinel__sub">{tailLabel}</span>
    </div>
    {evictedNode && (
      <div className="dk-dll-node" data-state="evicted" title="Evicted from list">
        <span className="dk-dll-node__role">{evictedNode.role ?? 'EVICTED'}</span>
        <div className="dk-dll-node__kv">
          <span className="dk-dll-node__k">k:{evictedNode.key}</span>
          <span className="dk-dll-node__v">={evictedNode.value}</span>
        </div>
      </div>
    )}
  </div>
);

/* ============================================================================
 * 3. DualHeapScale: Two-Heap / Priority Partition Visualizer
 * ========================================================================== */
export interface HeapItemSpec {
  id?: string | number;
  label: React.ReactNode;
  sub?: React.ReactNode;
  top?: boolean;
  stale?: boolean;
  tone?: DkTone;
}

export interface DualHeapScaleProps {
  leftTitle: string;
  leftBadge?: React.ReactNode;
  leftHighlight?: boolean;
  leftItems: HeapItemSpec[];
  leftEmpty?: string;
  rightTitle: string;
  rightBadge?: React.ReactNode;
  rightHighlight?: boolean;
  rightItems: HeapItemSpec[];
  rightEmpty?: string;
}

export const DualHeapScale: React.FC<DualHeapScaleProps> = ({
  leftTitle,
  leftBadge,
  leftHighlight,
  leftItems,
  leftEmpty = 'empty heap',
  rightTitle,
  rightBadge,
  rightHighlight,
  rightItems,
  rightEmpty = 'empty heap',
}) => (
  <div className="dk-dual-heaps">
    <div className="dk-heap-pane" data-highlight={leftHighlight ? 'true' : undefined}>
      <div className="dk-heap-head">
        <span className="dk-heap-title">{leftTitle}</span>
        {leftBadge && (
          <span className="dk-pill" data-tone={leftHighlight ? 'now' : 'look'}>
            {leftBadge}
          </span>
        )}
      </div>
      <div className="dk-heap-items">
        {leftItems.length === 0 ? (
          <span className="hk-empty">{leftEmpty}</span>
        ) : (
          leftItems.map((it, i) => (
            <div
              key={it.id ?? i}
              className="dk-heap-node"
              data-top={it.top ? 'true' : undefined}
              data-stale={it.stale ? 'true' : undefined}
              data-tone={it.tone}
            >
              <span>{it.label}</span>
              {it.sub && <span className="dk-pill__k">{it.sub}</span>}
            </div>
          ))
        )}
      </div>
    </div>

    <div className="dk-heap-pane" data-highlight={rightHighlight ? 'true' : undefined}>
      <div className="dk-heap-head">
        <span className="dk-heap-title">{rightTitle}</span>
        {rightBadge && (
          <span className="dk-pill" data-tone={rightHighlight ? 'now' : 'mem'}>
            {rightBadge}
          </span>
        )}
      </div>
      <div className="dk-heap-items">
        {rightItems.length === 0 ? (
          <span className="hk-empty">{rightEmpty}</span>
        ) : (
          rightItems.map((it, i) => (
            <div
              key={it.id ?? i}
              className="dk-heap-node"
              data-top={it.top ? 'true' : undefined}
              data-stale={it.stale ? 'true' : undefined}
              data-tone={it.tone}
            >
              <span>{it.label}</span>
              {it.sub && <span className="dk-pill__k">{it.sub}</span>}
            </div>
          ))
        )}
      </div>
    </div>
  </div>
);

/* ============================================================================
 * 4. IntervalTrack: Proportional Coordinate Timeline + Segment Chips
 * ========================================================================== */
export interface IntervalSegSpec {
  start: number;
  end: number;
  label?: string;
  tone?: 'good' | 'now' | 'bad' | 'look';
}

export interface IntervalTrackProps {
  minCoord: number;
  maxCoord: number;
  segments: IntervalSegSpec[];
  probe?: IntervalSegSpec | null;
}

export const IntervalTrack: React.FC<IntervalTrackProps> = ({
  minCoord,
  maxCoord,
  segments,
  probe,
}) => {
  const span = Math.max(1, maxCoord - minCoord);
  const toPct = (x: number) => Math.max(0, Math.min(100, ((x - minCoord) / span) * 100));

  return (
    <div className="dk-timeline">
      <div className="dk-interval-bar-track">
        {segments.map((seg, i) => {
          const left = toPct(seg.start);
          const right = toPct(seg.end);
          const width = Math.max(4, right - left);
          return (
            <div
              key={`${seg.start}-${seg.end}-${i}`}
              className="dk-interval-seg"
              data-tone={seg.tone ?? 'good'}
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`[${seg.start}, ${seg.end})`}
            >
              {seg.label ?? `[${seg.start},${seg.end})`}
            </div>
          );
        })}
        {probe && (
          <div
            className="dk-interval-seg"
            data-tone={probe.tone ?? 'now'}
            style={{
              left: `${toPct(probe.start)}%`,
              width: `${Math.max(5, toPct(probe.end) - toPct(probe.start))}%`,
            }}
            title={`Probe [${probe.start}, ${probe.end})`}
          >
            {probe.label ?? `[${probe.start},${probe.end})`}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. ServerRackGrid: Server / Room Pool Cards with Load Meter & Busy Timer
 * ========================================================================== */
export interface ServerRackItem {
  id: string | number;
  title: string;
  statusLabel: string;
  state: 'free' | 'busy';
  count?: number;
  maxCount?: number;
  assigned?: boolean;
  winner?: boolean;
  detail?: React.ReactNode;
}

export const ServerRackGrid: React.FC<{ items: ServerRackItem[] }> = ({ items }) => (
  <div className="dk-rack-grid">
    {items.map((srv) => {
      const max = Math.max(1, srv.maxCount ?? 1);
      const pct = srv.count !== undefined ? Math.min(100, Math.round((srv.count / max) * 100)) : 0;
      return (
        <div
          key={srv.id}
          className="dk-rack-card"
          data-state={srv.state}
          data-assigned={srv.assigned ? 'true' : undefined}
          data-winner={srv.winner ? 'true' : undefined}
        >
          <div className="dk-rack-card__head">
            <span className="dk-rack-card__id">{srv.title}</span>
            <span className="dk-rack-card__status">{srv.statusLabel}</span>
          </div>
          {srv.detail && (
            <div className="dk-pill__k" style={{ fontSize: '10px' }}>
              {srv.detail}
            </div>
          )}
          {srv.count !== undefined && (
            <div className="dk-meter" title={`Handled: ${srv.count}`}>
              <div className="dk-meter__fill" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      );
    })}
  </div>
);

/* ============================================================================
 * 6. Pane, KVMap, TokenRow, OutputPill & ArrayCanvas Helpers
 * ========================================================================== */
export interface PaneProps {
  label: React.ReactNode;
  tag?: React.ReactNode | undefined;
  tagTone?: DkTone | undefined;
  children: React.ReactNode;
}

export const Pane: React.FC<PaneProps> = ({ label, tag, tagTone = 'look', children }) => (
  <section className="dk-pane">
    <header className="dk-pane__head">
      <span className="dk-pane__title">{label}</span>
      {tag !== undefined && tag !== null && tag !== '' && (
        <span className="dk-pill" data-tone={tagTone}>
          {tag}
        </span>
      )}
    </header>
    <div className="dk-pane__body">{children}</div>
  </section>
);

export interface KVSpec {
  k: React.ReactNode;
  v: React.ReactNode;
  state?: ('idle' | 'fresh' | 'bumped' | 'hit' | 'gone' | string) | undefined;
}

export const KVMap: React.FC<{ entries: readonly KVSpec[]; emptyText?: string | undefined }> = ({
  entries,
  emptyText = 'empty',
}) =>
  entries.length === 0 ? (
    <span className="hk-empty">{emptyText}</span>
  ) : (
    <div className="dk-kv-grid">
      {entries.map((entry, idx) => (
        <div
          key={`${typeof entry.k === 'string' || typeof entry.k === 'number' ? String(entry.k) : 'k'}-${idx}`}
          className="dk-kv-tile"
          data-state={entry.state ?? 'idle'}
        >
          <span className="dk-kv-tile__k">{entry.k}</span>
          <span className="dk-kv-tile__v">{entry.v}</span>
        </div>
      ))}
    </div>
  );

export interface TokenSpec {
  id?: string | number | undefined;
  text: React.ReactNode;
  idx?: React.ReactNode | undefined;
  sub?: React.ReactNode | undefined;
  state?: ('idle' | 'active' | 'stored' | 'hit' | 'miss' | string) | undefined;
}

export const TokenRow: React.FC<{
  tokens: readonly TokenSpec[];
  emptyText?: string | undefined;
}> = ({ tokens, emptyText = 'empty' }) =>
  tokens.length === 0 ? (
    <span className="hk-empty">{emptyText}</span>
  ) : (
    <div className="dk-token-row">
      {tokens.map((tok, i) => (
        <div key={tok.id ?? i} className="dk-token" data-state={tok.state ?? 'idle'}>
          {tok.idx !== undefined && tok.idx !== null && (
            <span className="dk-token__idx">{tok.idx}</span>
          )}
          <span className="dk-token__val">{tok.text}</span>
          {tok.sub !== undefined && tok.sub !== null && tok.sub !== '' && (
            <span className="dk-token__sub">{tok.sub}</span>
          )}
        </div>
      ))}
    </div>
  );

export interface OutputItem {
  text: React.ReactNode;
  fresh?: boolean | undefined;
  tag?: React.ReactNode | undefined;
}

export const OutputPill: React.FC<{
  label: React.ReactNode;
  items: readonly OutputItem[];
  tone?: DkTone | undefined;
  emptyText?: string | undefined;
}> = ({ label, items, tone = 'good', emptyText = 'none yet' }) => (
  <div className="dk-out-bar" data-tone={tone}>
    <span className="dk-out-bar__label">{label}</span>
    <div className="dk-out-bar__chips">
      {items.length === 0 ? (
        <span className="hk-empty">{emptyText}</span>
      ) : (
        items.map((item, i) => (
          <span
            key={i}
            className="dk-out-chip"
            data-fresh={item.fresh ? 'true' : undefined}
            data-tone={item.tag === 'miss' ? 'bad' : tone}
          >
            <span>{item.text}</span>
            {item.tag !== undefined && item.tag !== null && item.tag !== '' && (
              <span className="dk-out-chip__tag">{item.tag}</span>
            )}
          </span>
        ))
      )}
    </div>
  </div>
);

export interface DkStepSpec {
  id: string;
  label: string;
}

export function dkSteps(...labels: string[]): DkStepSpec[] {
  return labels.map((label, idx) => ({ id: `step-${idx}`, label }));
}

export interface DkMetaInput {
  k: string;
  v: string | number;
  tone?: ('now' | 'look' | 'mem' | 'good' | 'bad' | 'idle' | 'yes' | 'no') | undefined;
}

export function dkMeta(
  entries: readonly DkMetaInput[],
): { k: string; v: string; tone?: 'yes' | 'no' }[] {
  return entries.map((e) => {
    const tone: 'yes' | 'no' | undefined =
      e.tone === 'good' || e.tone === 'yes'
        ? 'yes'
        : e.tone === 'bad' || e.tone === 'no'
          ? 'no'
          : undefined;
    return tone ? { k: e.k, v: String(e.v), tone } : { k: e.k, v: String(e.v) };
  });
}
