import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { spendFraming } from '../engine/tally';
import { cellKey, useTallyBoard } from '../FrequencyCountGameProvider';

const PHASE_LABEL = {
  tally: 'count',
  cancel: 'cancel',
  spend: 'spend',
  sweep: 'sweep',
  pick: 'pick',
  scan: 'scan',
  done: 'settled',
} as const;

/**
 * What the rail being walked is called, phase by phase and mode by mode.
 *
 * The spend rails are named by the LEVEL's framing, not by how many demands
 * this rung happens to hold: a subset-words rung with one word is still a text
 * and a word, and calling it a magazine and a note would contradict the
 * objective printed above the same board.
 */
function railLabel(
  phase: keyof typeof PHASE_LABEL,
  mode: 'cancel' | 'spend' | 'buckets' | 'unique' | 'mode' | 'custom',
  demandAt: number,
  demandCount: number,
  framing: 'note' | 'words',
): string {
  if (phase === 'tally') {
    if (mode === 'cancel') return 's — every letter adds one';
    if (mode === 'spend')
      return framing === 'words' ? 'text — count it once' : 'magazine — count it once';
    if (mode === 'mode') return 'shelf — one cost per book';
    if (mode === 'custom') return 's — count every letter';
    return 'input — one touch per item';
  }
  if (phase === 'cancel') return 't — every letter takes one';
  if (phase === 'spend') {
    return framing === 'words'
      ? `word ${demandAt + 1} of ${demandCount} — each letter spends one`
      : 'note — each letter spends one';
  }
  if (phase === 'sweep') return 'buckets high to low — e collects, q stops at k';
  if (phase === 'pick') return 'shelf — waiting for the mode';
  if (phase === 'scan') {
    if (mode === 'unique') return 'original order — x past repeats, e on the first 1';
    if (mode === 'mode') return 'shelf again — e collects the mode cost, x skips';
    return 'order string, then the rest of the rack';
  }
  return 'rail spent';
}

export const TallyBoard = memo(function TallyBoard() {
  const { level, state, keys, rail, item, complete, handleKey } = useTallyBoard();
  const sweeping = state.phase === 'sweep';
  const picking = state.phase === 'pick';
  const touching = state.phase === 'tally' || state.phase === 'cancel' || state.phase === 'spend';
  const maxCount = Math.max(0, ...state.counts);

  const buckets: { count: number; keys: string[] }[] = [];
  if (sweeping || (complete && level.mode === 'buckets')) {
    for (let count = maxCount; count >= 1; count -= 1) {
      buckets.push({ count, keys: keys.filter((_, index) => state.counts[index] === count) });
    }
  }

  return (
    <div
      data-dojo-shake
      className="tally-board"
      role="group"
      aria-label="Frequency rack with an input rail and a second pass"
    >
      <p className="tally-board__head">
        <span className="tally-board__phase">{PHASE_LABEL[state.phase]}</span>
        {level.mode === 'buckets' ? (
          <span className="tally-board__ask">k = {level.k}</span>
        ) : level.mode === 'custom' ? (
          <span className="tally-board__ask">order {level.order.join('')}</span>
        ) : level.mode === 'cancel' ? (
          <span className="tally-board__ask">
            s {level.source.join('')} · t {level.demands[0]?.join('') ?? ''}
          </span>
        ) : level.mode === 'spend' && level.demands.length > 1 ? (
          <span className="tally-board__ask">
            {countLabel(level.demands.length, 'word')} to check
          </span>
        ) : null}
        {complete ? <span className="tally-board__ask">both passes done</span> : null}
      </p>

      <section className="tally-board__strip" aria-label="Rail">
        <p className="tally-board__strip-label">
          {railLabel(
            state.phase,
            level.mode,
            state.demandAt,
            level.demands.length,
            spendFraming(level),
          )}
        </p>
        <div className="tally-board__cells" role="list" aria-label="Rail items">
          {rail.length === 0 ? (
            <span className="tally-board__empty">
              {picking ? 'the rack decides this one' : 'nothing on the rail'}
            </span>
          ) : (
            rail.map((entry, index) => (
              <span
                key={index}
                role="listitem"
                className={cn(
                  'tally-item',
                  index < state.at && 'tally-item--past',
                  index === state.at && !complete && 'tally-item--live',
                )}
                aria-label={`${entry}${index === state.at ? ', under the cursor' : index < state.at ? ', handled' : ''}`}
              >
                {level.mode === 'mode' && state.phase !== 'sweep' ? (
                  <span className="tally-item__tag">#{index + 1}</span>
                ) : null}
                {entry}
              </span>
            ))
          )}
        </div>
      </section>

      <section className="tally-board__rack" aria-label="Count rack">
        <p className="tally-board__strip-label">
          rack — one cell per key
          {touching ? ' · press the keycap of the item under the cursor' : ''}
          {picking ? ' · press the keycap of the biggest count' : ''}
        </p>
        <div className="tally-board__cells" role="group" aria-label="Rack cells">
          {keys.map((key, index) => {
            const count = state.counts[index] ?? 0;
            return (
              <button
                tabIndex={complete ? -1 : 0}
                key={key}
                type="button"
                className={cn(
                  'tally-cell',
                  count < 0 && 'tally-cell--negative',
                  count === 0 && state.phase !== 'tally' && 'tally-cell--empty',
                  state.picked === index && 'tally-cell--picked',
                  !complete && !sweeping && state.phase !== 'scan' && 'tally-cell--touchable',
                )}
                data-dojo-key={cellKey(index)}
                onClick={(event) => {
                  // A focused cell would take the next Enter or Space, the answer key.
                  if (event.detail > 0) event.currentTarget.blur();
                  handleKey(cellKey(index));
                }}
                disabled={complete}
                aria-label={`Cell ${cellKey(index)}, key ${key}, count ${count}`}
              >
                <span className="tally-cell__key">{cellKey(index)}</span>
                <span className="tally-cell__label">{key}</span>
                <span className="tally-cell__count">{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {buckets.length > 0 ? (
        <section className="tally-board__strip" aria-label="Count buckets">
          <p className="tally-board__strip-label">buckets[count] — swept from the top</p>
          <div className="tally-board__buckets">
            {buckets.map((bucket) => (
              <div key={bucket.count} className="tally-bucket" role="group">
                <span className="tally-bucket__count">{bucket.count}</span>
                <div className="tally-board__cells">
                  {bucket.keys.length === 0 ? (
                    <span className="tally-board__empty">empty</span>
                  ) : (
                    bucket.keys.map((key) => (
                      <span
                        key={key}
                        className={cn(
                          'tally-item',
                          state.emitted.includes(key) && 'tally-item--past',
                          key === item && !complete && 'tally-item--live',
                        )}
                      >
                        {key}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="tally-board__strip" aria-label="Output">
        <p className="tally-board__strip-label">
          {level.mode === 'cancel' || level.mode === 'spend'
            ? 'verdicts'
            : level.mode === 'unique'
              ? 'answer'
              : 'out'}
        </p>
        <div className="tally-board__cells" role="list" aria-label="Output so far">
          {level.mode === 'cancel' || level.mode === 'spend' ? (
            state.verdicts.length === 0 ? (
              <span className="tally-board__empty">nothing settled yet</span>
            ) : (
              state.verdicts.map((verdict, index) => (
                <span
                  key={index}
                  role="listitem"
                  className={cn(
                    'tally-verdict',
                    verdict ? 'tally-verdict--yes' : 'tally-verdict--no',
                  )}
                >
                  {level.demands.length > 1 ? `word ${index + 1}: ` : ''}
                  {verdict
                    ? level.mode === 'cancel'
                      ? 'anagram'
                      : 'fits'
                    : level.mode === 'cancel'
                      ? 'not an anagram'
                      : 'short'}
                </span>
              ))
            )
          ) : level.mode === 'unique' ? (
            state.answer === null ? (
              <span className="tally-board__empty">not found yet</span>
            ) : (
              <span role="listitem" className="tally-verdict tally-verdict--yes">
                {state.answer === -1
                  ? '-1 — none unique'
                  : `index ${state.answer} (${level.source[state.answer]})`}
              </span>
            )
          ) : state.emitted.length === 0 ? (
            <span className="tally-board__empty">nothing out yet</span>
          ) : (
            state.emitted.map((entry, index) => (
              <span key={index} role="listitem" className="tally-item tally-item--out">
                {entry}
              </span>
            ))
          )}
        </div>
      </section>
    </div>
  );
});
