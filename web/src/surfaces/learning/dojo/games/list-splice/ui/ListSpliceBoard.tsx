import { memo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { LRU_HEAD, LRU_TAIL, walkOrder, type SpliceState } from '../engine/splice';
import { useSpliceBoard } from '../ListSpliceGameProvider';

function label(state: SpliceState, index: number | null | undefined): string {
  if (index === null || index === undefined) return '⌀';
  const node = state.nodes[index];
  if (!node) return '⌀';
  if (node.sentinel === 'head') return 'H';
  if (node.sentinel === 'tail') return 'T';
  return node.key !== null ? `k${node.key}` : `${node.value}`;
}

/** One node: its value, where its pointers go, and what the cursor thinks of it. */
function Node({
  index,
  state,
  doubly,
  cursor,
  onCount,
}: {
  index: number;
  state: SpliceState;
  doubly: boolean;
  cursor: boolean;
  /** Ring modes: the node the count or the gap is looking at, just after the cursor. */
  onCount?: boolean;
}) {
  const node = state.nodes[index]!;
  const dead = !state.alive[index] && state.held !== index;
  const stale = state.back?.node === index;
  const next = state.next[index] ?? null;
  const prev = state.prev[index] ?? null;
  return (
    <div
      className={cn(
        'splice-node',
        node.sentinel && 'splice-node--sentinel',
        cursor && 'splice-node--cursor',
        onCount && 'splice-node--count',
        dead && 'splice-node--dead',
        stale && 'splice-node--stale',
      )}
      role="listitem"
      aria-label={`${node.sentinel ?? (node.key !== null ? `key ${node.key}, value ${node.value}` : `${node.value}`)}${cursor ? ', cursor' : ''}${dead ? ', cut' : ''}${stale ? ', prev stale' : ''}`}
    >
      <span className="splice-node__cell">
        {node.sentinel ? (
          <span className="splice-node__sentinel">{node.sentinel}</span>
        ) : node.key !== null ? (
          <>
            <span className="splice-node__key">k{node.key}</span>
            <span>{node.value}</span>
          </>
        ) : (
          <span>{node.value}</span>
        )}
      </span>
      <span className="splice-node__ptrs" aria-hidden>
        {doubly ? (
          <span className={stale ? 'splice-node__ptr--stale' : undefined}>
            ← {label(state, prev)}
          </span>
        ) : null}
        <span>→ {label(state, next)}</span>
      </span>
      {cursor ? (
        <span className="splice-node__tag" aria-hidden>
          cur
        </span>
      ) : null}
    </div>
  );
}

function RowBoard() {
  const { level, state, liveOp } = useSpliceBoard();
  const lru = state.mode === 'lru';
  const order = lru
    ? [LRU_HEAD, ...walkOrder(state), LRU_TAIL]
    : state.nodes.map((_, index) => index);
  const held = state.held;
  const mapEntries = Object.entries(state.map).map(([key, index]) => ({
    key: Number(key),
    index: Number(index),
  }));

  return (
    <>
      <div className="splice-board__row" role="list" aria-label="The list, head first">
        {order.map((index) => (
          <Node key={index} index={index} state={state} doubly cursor={state.cur === index} />
        ))}
      </div>
      <div className="splice-board__strips">
        <div className="splice-board__strip">
          <span className="splice-board__strip-label">in hand</span>
          {held === null ? (
            <span className="splice-board__empty">nothing lifted</span>
          ) : (
            <span className="splice-hand">
              {label(state, held)}
              {state.nodes[held]!.key !== null ? ` · ${state.nodes[held]!.value}` : ''}
              <span className="splice-hand__ptrs">
                ← {label(state, state.prev[held] ?? null)} · →{' '}
                {label(state, state.next[held] ?? null)}
              </span>
            </span>
          )}
        </div>
        {lru ? (
          <>
            <div className="splice-board__strip">
              <span className="splice-board__strip-label">map · key → node</span>
              {mapEntries.length === 0 ? (
                <span className="splice-board__empty">empty</span>
              ) : (
                <span className="splice-board__cells">
                  {mapEntries
                    .sort((a, b) => a.key - b.key)
                    .map((entry) => (
                      <span key={entry.key} className="splice-map">
                        {entry.key} → {state.nodes[entry.index]!.value}
                      </span>
                    ))}
                </span>
              )}
            </div>
            <div className="splice-board__strip">
              <span className="splice-board__strip-label">op strip</span>
              <span className="splice-board__cells">
                {(level.ops ?? []).map((op, at) => (
                  <span
                    key={at}
                    className={cn(
                      'splice-op',
                      at < state.opIndex && 'splice-op--done',
                      at === state.opIndex && 'splice-op--live',
                    )}
                  >
                    {op.kind} {op.key}
                    {op.kind === 'put' ? `=${op.value}` : ''}
                    {op.kind === 'get' && at < state.opIndex
                      ? ` ⇒ ${state.answers[(level.ops ?? []).slice(0, at).filter((o) => o.kind === 'get').length] ?? 'miss'}`
                      : ''}
                  </span>
                ))}
              </span>
            </div>
            <div className="splice-board__strip">
              <span className="splice-board__strip-label">capacity</span>
              <span
                className="splice-board__cells"
                aria-label={`${state.size} of ${level.capacity}`}
              >
                {Array.from({ length: Math.max(level.capacity ?? 0, state.size) }, (_, at) => (
                  <span
                    key={at}
                    className={cn(
                      'splice-gauge',
                      at < state.size && 'splice-gauge--full',
                      at >= (level.capacity ?? 0) && 'splice-gauge--over',
                    )}
                  />
                ))}
                {liveOp ? (
                  <span className="splice-board__ask">
                    live: {liveOp.kind} {liveOp.key}
                  </span>
                ) : null}
              </span>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

function RingBoard() {
  const { level, state, liveInsert } = useSpliceBoard();
  const josephus = state.mode === 'josephus';
  const positions = josephus ? state.nodes.map((_, index) => index) : walkOrder(state);
  const after = state.cur === null ? null : (state.next[state.cur] ?? null);
  const held = state.held;

  return (
    <>
      <div
        className="splice-ring"
        style={{ '--splice-n': positions.length } as CSSProperties}
        role="list"
        aria-label={josephus ? 'The ring of soldiers' : 'The sorted ring, head first'}
      >
        {positions.map((index, at) => (
          <div
            key={index}
            className="splice-ring__seat"
            style={{ '--splice-i': at } as CSSProperties}
          >
            <Node
              index={index}
              state={state}
              doubly={false}
              cursor={state.cur === index}
              onCount={after === index && state.alive[index] === true}
            />
          </div>
        ))}
        <div className="splice-ring__centre" aria-live="polite">
          {josephus ? (
            <>
              <span className="splice-ring__big">{state.step}</span>
              <span className="splice-ring__small">of {level.k}</span>
            </>
          ) : held !== null ? (
            <>
              <span className="splice-ring__small">in hand</span>
              <span className="splice-ring__big">{state.nodes[held]!.value}</span>
              <span className="splice-ring__small">
                gap {state.cur === null ? '⌀' : label(state, state.cur)} → {label(state, after)}
              </span>
            </>
          ) : (
            <span className="splice-ring__small">ring settled</span>
          )}
        </div>
      </div>
      {!josephus ? (
        <div className="splice-board__strip">
          <span className="splice-board__strip-label">values to link in</span>
          <span className="splice-board__cells">
            {(level.inserts ?? []).map((value, at) => (
              <span
                key={at}
                className={cn(
                  'splice-op',
                  at < state.opIndex && 'splice-op--done',
                  at === state.opIndex && 'splice-op--live',
                )}
              >
                {value}
              </span>
            ))}
            {liveInsert !== null ? (
              <span className="splice-board__ask">
                walked {state.walked} of {state.size}
              </span>
            ) : null}
          </span>
        </div>
      ) : (
        <p className="splice-board__ask">
          {state.size} standing · the cursor stays on the man before the count, so the cut is always
          cur.next
        </p>
      )}
    </>
  );
}

export const ListSpliceBoard = memo(function ListSpliceBoard() {
  const { state, complete } = useSpliceBoard();
  const ring = state.mode === 'josephus' || state.mode === 'sortedRing';

  return (
    <div
      data-dojo-shake
      className={cn('splice-board', ring && 'splice-board--ring')}
      role="group"
      aria-label="Linked list being spliced by hand"
    >
      {state.back || complete ? (
        <p className="splice-board__head">
          {state.back ? (
            <span className="splice-board__owed">
              back write owed: {label(state, state.back.node)}.prev ={' '}
              {label(state, state.back.expect)}
            </span>
          ) : null}
          {complete ? <span className="splice-board__ask">every pointer agrees</span> : null}
        </p>
      ) : null}
      {ring ? <RingBoard /> : <RowBoard />}
    </div>
  );
});
