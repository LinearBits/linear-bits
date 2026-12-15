import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { pathValues, type ChooseLevel } from '../engine/choose';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { formatAnswer, useTakeSkipBoard } from '../TakeSkipGameProvider';

const MODE_LABEL = { subsets: 'subsets', choose: 'choose k', budget: 'exact sum' } as const;

/**
 * The rules THIS board runs, never the mode's full menu: a board with no twinned
 * value never skips a twin, and a k of 1 leaves no start with too few items behind.
 */
function ruleLabel(level: ChooseLevel): string {
  if (level.mode === 'subsets') return 'record at every call · no prune';
  if (level.mode === 'choose') {
    return (level.k ?? 0) > 1
      ? 'record when the path is k long · break when too few remain'
      : 'record when the path is k long · no prune at k = 1';
  }
  const twins = new Set(level.items).size < level.items.length;
  return twins
    ? 'record at remainder 0 · skip a twin · break when over budget'
    : 'record at remainder 0 · break when over budget';
}

const BAN_LABEL = {
  overBudget: 'over budget — break',
  duplicate: 'twin — skip one',
  tooFewLeft: 'too few left — break',
} as const;

export const TakeSkipBoard = memo(function TakeSkipBoard() {
  const { level, state, remaining, ban, owed, closed, expectedCount, complete, handleKey } =
    useTakeSkipBoard();
  const rule = useMemo(() => ruleLabel(level), [level]);
  const taken = useMemo(() => new Set(state.path), [state.path]);
  const pointerOn = !complete && state.pointer < level.items.length;
  const path = pathValues(level, state.path);
  const lastTaken = state.path[state.path.length - 1];
  const liveEnd = !complete && state.pointer >= level.items.length;

  return (
    <div
      data-dojo-shake
      className="choose-board"
      role="group"
      aria-label="Start-index take and skip walk"
    >
      <p className="choose-board__head">
        <span className="choose-board__mode">{MODE_LABEL[level.mode]}</span>
        <span className="choose-board__rule">{rule}</span>
      </p>

      <div className="choose-board__strip">
        <p className="choose-board__strip-label">
          items · the pointer is the start index of this call
        </p>
        <div className="choose-board__items" role="list" aria-label="Items">
          {level.items.map((value, index) => {
            const isTaken = taken.has(index);
            const live = pointerOn && index === state.pointer;
            const passed = !isTaken && index < state.pointer;
            const banned = live && ban !== null;
            return (
              <span key={index} role="listitem" className="choose-board__slot">
                <span
                  className={cn(
                    'choose-cell',
                    isTaken && 'choose-cell--taken',
                    index === lastTaken && 'choose-cell--last',
                    passed && 'choose-cell--passed',
                    live && !banned && 'choose-cell--live',
                    banned && 'choose-cell--banned',
                  )}
                  aria-label={`item ${value}${isTaken ? ', taken' : ''}${live ? ', under the pointer' : ''}${banned ? `, ${BAN_LABEL[ban]}` : ''}`}
                >
                  {live && (
                    <DojoCellActionTab
                      action={owed ? 'Record answer' : banned ? 'Skip item (banned)' : 'Take item'}
                      actionKey={owed ? 'e' : banned ? 's' : 't'}
                      icon={owed ? '★' : banned ? '⏭' : '⚡'}
                      onClick={() => handleKey(owed ? 'e' : banned ? 's' : 't')}
                      variant="array"
                    />
                  )}
                  {value}
                </span>
                <span
                  className={cn('choose-board__pointer', live && 'choose-board__pointer--on')}
                  aria-hidden
                >
                  {live ? '▲' : ''}
                </span>
              </span>
            );
          })}
          <span className="choose-board__slot">
            <span
              className={cn('choose-cell choose-cell--end', liveEnd && 'choose-cell--live')}
              aria-label="end of the items"
            >
              {liveEnd && (
                <DojoCellActionTab
                  action={owed ? 'Record answer' : 'Backtrack'}
                  actionKey={owed ? 'e' : 'u'}
                  icon={owed ? '★' : '⌫'}
                  onClick={() => handleKey(owed ? 'e' : 'u')}
                  variant="array"
                />
              )}
              end
            </span>
            <span
              className={cn('choose-board__pointer', liveEnd && 'choose-board__pointer--on')}
              aria-hidden
            >
              {liveEnd ? '▲' : ''}
            </span>
          </span>
        </div>
        {!complete && ban !== null ? (
          <p className="choose-board__ban">
            {level.items[state.pointer]} · {BAN_LABEL[ban]}
          </p>
        ) : null}
      </div>

      <div className="choose-board__cols">
        <div className="choose-board__strip">
          <p className="choose-board__strip-label">path · this call's prefix</p>
          <div className="choose-board__tray" aria-label="Current path">
            <span
              className={cn(
                'choose-path',
                owed && 'choose-path--owed',
                closed && !owed && 'choose-path--closed',
              )}
            >
              {formatAnswer(path)}
            </span>
            <span className="choose-board__dial">
              {level.mode === 'subsets'
                ? owed
                  ? 'not yet recorded — e'
                  : 'recorded'
                : level.mode === 'choose'
                  ? `${state.path.length} of ${level.k} long`
                  : `${remaining} of ${level.target} remaining`}
            </span>
          </div>
        </div>

        <div className="choose-board__strip">
          <p className="choose-board__strip-label">
            ledger · {state.ledger.length} of {expectedCount}
          </p>
          <div className="choose-board__ledger" role="list" aria-label="Recorded answers">
            {state.ledger.length === 0 ? (
              <span className="choose-board__empty">nothing recorded yet</span>
            ) : (
              state.ledger.map((answer, index) => (
                <span
                  key={index}
                  role="listitem"
                  className={cn(
                    'choose-answer',
                    index === state.ledger.length - 1 && 'choose-answer--fresh',
                  )}
                >
                  {formatAnswer(answer)}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
