/** Random picker — who goes next, from the roster plus any extra names, with a synced spin. */
import { useEffect, useMemo, useState } from 'react';
import {
  DicesIcon,
  ListOrderedIcon,
  PlusIcon,
  RotateCcwIcon,
  ShuffleIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import { newId } from '../shared';
import { useToolkitTool } from '../toolkitStore';
import { useBoardPeople } from '../useBoardPeople';
import { Btn, EmptyState, PeerAvatar, RoomStrip, ToolHeader } from '../ui';
import { PICKER_TOOL, SPIN_MS, drawWinner, eligible, type PickerEntry } from './pickerLogic';
import { isImeComposing } from '@/lib/utils/keyboard';
import { shuffle } from '@/lib/utils/shuffle';

/** The names flicking past while a draw spins: its own clock, so only it re-renders. */
function SpinName({ pool }: { pool: readonly PickerEntry[] }) {
  const [flicker, setFlicker] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setFlicker((n) => n + 1), 70);
    return () => window.clearInterval(id);
  }, []);
  return <>{pool[flicker % Math.max(1, pool.length)]?.name ?? '…'}</>;
}

export function RandomPicker() {
  const { state, dispatch, room } = useToolkitTool(PICKER_TOOL);
  // Each screen spins for SPIN_MS from when it hears of the draw: `spinUntil`
  // is the host's clock, and a guest whose clock runs ahead saw no spin at all.
  const [spinning, setSpinning] = useState(false);
  useEffect(() => {
    if (state.spinUntil == null) {
      setSpinning(false);
      return;
    }
    setSpinning(true);
    // The spin ends here, even if the host never publishes the cleared
    // `spinUntil` (it left mid-spin).
    const timer = window.setTimeout(() => setSpinning(false), SPIN_MS + 50);
    return () => window.clearTimeout(timer);
  }, [state.spinUntil]);
  const [extraDraft, setExtraDraft] = useState('');

  const roster = useMemo<PickerEntry[]>(
    () => room.peers.map((peer) => ({ id: peer.id, name: peer.name })),
    [room.peers],
  );
  const pool = useMemo(() => [...roster, ...state.extras], [roster, state.extras]);
  const candidates = useMemo(() => eligible(state, roster), [state, roster]);
  const boardNames = useBoardPeople(pool).boardOnly.map((person) => person.name);

  const pick = () => {
    const winner = drawWinner(candidates);
    if (!winner) return;
    dispatch({ type: 'pick', winner, spinUntil: Date.now() + SPIN_MS });
  };

  const addExtra = () => {
    if (!extraDraft.trim()) return;
    dispatch({ type: 'addExtra', id: newId(), name: extraDraft });
    setExtraDraft('');
  };

  const addBoardPeople = () => {
    for (const name of boardNames) dispatch({ type: 'addExtra', id: newId(), name });
  };

  const pickedIds = new Set(state.picked.map((item) => item.id));

  return (
    <div className="tk-tool" role="region" aria-label="Random picker">
      <ToolHeader
        icon={DicesIcon}
        badge="Random picker"
        title="Who goes next?"
        blurb="Draw a name from the room — no repeats until everyone has had a turn — or shuffle a speaking order."
        actions={
          room.isHost ? (
            <>
              <Btn
                onClick={() =>
                  dispatch({
                    type: 'setOrder',
                    order: shuffle(pool.filter((entry) => !state.excluded.includes(entry.id))),
                  })
                }
                disabled={pool.length < 2}
              >
                <ListOrderedIcon size={14} /> Shuffle order
              </Btn>
              <Btn
                variant="ghost"
                onClick={() => dispatch({ type: 'resetPicked' })}
                disabled={state.picked.length === 0 && !state.current}
              >
                <RotateCcwIcon size={14} /> Reset
              </Btn>
            </>
          ) : null
        }
      />
      <RoomStrip
        room={room}
        hint="Solo — add names below to draw from; once live the roster fills in by itself."
      />

      <div className="tk-columns">
        <div className="tk-stack">
          <section
            className="tk-picker-stage"
            aria-live="polite"
            aria-busy={spinning}
            aria-label="Pick result"
          >
            {state.current || spinning ? (
              <>
                <span className="tk-label">{spinning ? 'Drawing…' : 'Up next'}</span>
                <div
                  className={`tk-picker-name ${spinning ? 'is-spinning' : 'is-winner'}`}
                  key={spinning ? 'spin' : state.current?.id}
                >
                  {spinning ? <SpinName pool={pool} /> : (state.current?.name ?? '')}
                </div>
              </>
            ) : (
              <>
                <span className="tk-label">Ready</span>
                <div className="tk-picker-name" style={{ color: 'var(--text-3)' }}>
                  {candidates.length === 0
                    ? 'Nobody left to draw'
                    : `${candidates.length} in the hat`}
                </div>
              </>
            )}
            {room.isHost ? (
              <Btn
                variant="primary"
                onClick={pick}
                disabled={candidates.length === 0 || spinning}
                style={{ minHeight: 40, padding: '8px 18px', fontSize: 14 }}
              >
                <ShuffleIcon size={15} /> {state.current ? 'Pick another' : 'Pick someone'}
              </Btn>
            ) : (
              <p className="tk-note">The facilitator draws the names.</p>
            )}
            {candidates.length === 0 && state.noRepeat && pool.length > 0 && room.isHost ? (
              <p className="tk-note">Everyone has had a turn — reset to start over.</p>
            ) : null}
          </section>

          {state.order ? (
            <section className="tk-card" aria-label="Speaking order">
              <div className="tk-card-head">
                <h4>Speaking order</h4>
                {room.isHost ? (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => dispatch({ type: 'setOrder', order: null })}
                  >
                    Clear
                  </Btn>
                ) : null}
              </div>
              <ol className="tk-order-list">
                {state.order.map((entry) => (
                  <li key={entry.id}>{entry.name}</li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>

        <div className="tk-stack">
          <section className="tk-card" aria-label="Names">
            <div className="tk-card-head">
              <h4>In the hat</h4>
              {room.isHost ? (
                <label className="tk-checkbox">
                  <input
                    type="checkbox"
                    checked={state.noRepeat}
                    onChange={(event) =>
                      dispatch({ type: 'setNoRepeat', noRepeat: event.target.checked })
                    }
                  />
                  No repeats
                </label>
              ) : null}
            </div>
            {pool.length === 0 ? <EmptyState>Add a few names to draw from.</EmptyState> : null}
            <div className="tk-picker-pool">
              {pool.map((entry) => {
                const out = state.excluded.includes(entry.id);
                const picked = pickedIds.has(entry.id);
                const extra = state.extras.some((item) => item.id === entry.id);
                return (
                  <div
                    key={entry.id}
                    className={`tk-picker-pool__row ${out ? 'is-out' : picked && state.noRepeat ? 'is-picked' : ''}`}
                  >
                    {room.isHost ? (
                      <input
                        type="checkbox"
                        checked={!out}
                        aria-label={`Include ${entry.name}`}
                        onChange={() => dispatch({ type: 'toggleExclude', id: entry.id })}
                      />
                    ) : null}
                    <PeerAvatar peer={entry} size={22} />
                    <span style={{ flex: 1, minWidth: 0 }}>{entry.name}</span>
                    {picked ? <span className="tk-label">picked</span> : null}
                    {extra && room.isHost ? (
                      <Btn
                        size="sm"
                        variant="ghost"
                        className="is-icon"
                        aria-label={`Remove ${entry.name}`}
                        onClick={() => dispatch({ type: 'removeExtra', id: entry.id })}
                      >
                        <XIcon size={12} />
                      </Btn>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {room.isHost ? (
              <div className="tk-composer">
                <input
                  className="tk-input is-sm"
                  placeholder="Add a name…"
                  aria-label="Add a name"
                  value={extraDraft}
                  onChange={(event) => setExtraDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !isImeComposing(event)) addExtra();
                  }}
                />
                <Btn
                  size="sm"
                  variant="primary"
                  className="is-icon"
                  aria-label="Add name"
                  disabled={!extraDraft.trim()}
                  onClick={addExtra}
                >
                  <PlusIcon size={13} />
                </Btn>
              </div>
            ) : null}
            {room.isHost && boardNames.length ? (
              <Btn
                size="sm"
                variant="ghost"
                onClick={addBoardPeople}
                title={`Add ${boardNames.join(', ')}`}
              >
                <UsersIcon size={13} aria-hidden /> Add everyone on the board · {boardNames.length}
              </Btn>
            ) : null}
          </section>
          {state.picked.length > 0 ? (
            <section className="tk-card is-soft" aria-label="Already picked">
              <h4>Already picked</h4>
              <ol className="tk-order-list" style={{ fontWeight: 500 }}>
                {state.picked.map((item, index) => (
                  <li key={`${item.id}-${index}`}>{item.name}</li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
