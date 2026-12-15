import { memo, useMemo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { itemLabel, useSackBoard } from '../KnapsackGameProvider';

export const KnapsackBoard = memo(function KnapsackBoard() {
  const { level, state, current, offer, reach, packed, complete, handleKey } = useSackBoard();
  const once = level.mode === 'once';
  const sweeping = state.direction !== null && state.cursor !== null;
  const reachSet = useMemo(() => new Set(reach), [reach]);
  const packedSet = useMemo(() => new Set(packed), [packed]);
  const cells = level.capacity + 1;

  return (
    <div
      data-dojo-shake
      className="sack-board"
      role="group"
      aria-label={once ? 'One-row 0/1 knapsack sweep' : 'One-row coin-change counting sweep'}
    >
      <p className="sack-board__head">
        <span className="sack-board__mode">{once ? 'once only' : 'unbounded'}</span>
        <span className="sack-board__cap">
          {once ? `capacity ${level.capacity}` : `amount ${level.capacity}`}
        </span>
        {sweeping && current && offer ? (
          <span className="sack-board__ask">
            {once
              ? `dp[${state.cursor}] = max(${offer.have}, dp[${offer.read}] + ${current.value}) = ${offer.offer}`
              : `dp[${state.cursor}] = ${offer.have} + dp[${offer.read}] = ${offer.have + offer.offer}`}
          </span>
        ) : null}
        {!sweeping && current && !complete ? (
          <span className="sack-board__ask">
            {once
              ? 'point the sweep: ← for a once-only item'
              : 'point the sweep: → for a reusable coin'}
          </span>
        ) : null}
        {complete ? (
          <span className="sack-board__ask">
            {once
              ? `dp[${level.capacity}] = ${state.dp[level.capacity]}`
              : `dp[${level.capacity}] = ${state.dp[level.capacity]} ways`}
          </span>
        ) : null}
      </p>

      <div className="sack-board__body">
        <section className="sack-board__items" aria-label={once ? 'Items' : 'Coins'}>
          <p className="sack-board__col-label">{once ? 'items · weight / value' : 'coins'}</p>
          <ol className="sack-board__list">
            {level.items.map((item, index) => {
              const live = index === state.item && !complete;
              const done = index < state.item;
              return (
                <li
                  key={index}
                  className={cn(
                    'sack-item',
                    live && 'sack-item--live',
                    done && 'sack-item--done',
                    complete && once && packedSet.has(index) && 'sack-item--packed',
                    complete && once && !packedSet.has(index) && 'sack-item--left',
                  )}
                  aria-current={live ? 'step' : undefined}
                  aria-label={`${itemLabel(level, item)}${live ? ', on the sweep' : done ? ', swept' : ''}${complete && once ? (packedSet.has(index) ? ', packed' : ', left out') : ''}`}
                >
                  {live && !sweeping ? (
                    <DojoCellActionTab
                      action={once ? 'Sweep left (h)' : 'Sweep right (l)'}
                      actionKey={once ? 'h' : 'l'}
                      icon="⚡"
                      onClick={() => handleKey(once ? 'h' : 'l')}
                      variant="array"
                    />
                  ) : null}
                  <span className="sack-item__label">{itemLabel(level, item)}</span>
                  {live && state.direction ? (
                    <span className="sack-item__dir" aria-hidden>
                      {state.direction === 'left' ? '←' : '→'}
                    </span>
                  ) : null}
                  {complete && once ? (
                    <span className="sack-item__tag">{packedSet.has(index) ? 'in' : 'out'}</span>
                  ) : done ? (
                    <span className="sack-item__tag">swept</span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>

        <section className="sack-board__row-wrap" aria-label="Capacity row">
          <p className="sack-board__col-label">
            {once ? 'dp[w] · best value for capacity w' : 'dp[w] · ways to make w'}
          </p>
          <div
            className="sack-board__row"
            role="list"
            style={{ '--sack-cols': cells } as CSSProperties}
          >
            {state.dp.map((value, w) => {
              const isCursor = sweeping && w === state.cursor;
              const isRead = sweeping && offer !== null && w === offer.read;
              const outOfReach = current !== null && !complete && !reachSet.has(w);
              const visited =
                sweeping &&
                reachSet.has(w) &&
                !isCursor &&
                (state.direction === 'left' ? w > state.cursor! : w < state.cursor!);
              return (
                <div
                  key={w}
                  role="listitem"
                  className="sack-cell-wrap"
                  aria-label={`dp[${w}] = ${value}${isCursor ? ', under the cursor' : ''}${isRead ? ', being read' : ''}${outOfReach ? ', below this weight' : ''}`}
                >
                  <span className="sack-cell__index" aria-hidden>
                    {w}
                  </span>
                  <span
                    className={cn(
                      'sack-cell',
                      isCursor && 'sack-cell--cursor',
                      isRead && 'sack-cell--read',
                      outOfReach && 'sack-cell--out',
                      visited && 'sack-cell--visited',
                      complete && w === level.capacity && 'sack-cell--final',
                    )}
                  >
                    {isCursor && !complete ? (
                      <DojoCellActionTab
                        action={offer ? 'Commit (Enter)' : 'Step (Enter)'}
                        actionKey="Enter"
                        icon="⚡"
                        onClick={() => handleKey('Enter')}
                        variant="array"
                      />
                    ) : null}
                    {value}
                  </span>
                </div>
              );
            })}
          </div>
          {sweeping && current ? (
            <p className="sack-board__note">
              {state.direction === 'left'
                ? `sweeping ← from dp[${level.capacity}] down to dp[${current.weight}]`
                : `sweeping → from dp[${current.weight}] up to dp[${level.capacity}]`}
              {' · '}cells below {current.weight} cannot hold this {once ? 'item' : 'coin'}
            </p>
          ) : null}
          {complete && once ? (
            <p className="sack-board__note">
              packed:{' '}
              {packed.length === 0
                ? 'nothing'
                : packed.map((index) => itemLabel(level, level.items[index]!)).join(' · ')}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
});
