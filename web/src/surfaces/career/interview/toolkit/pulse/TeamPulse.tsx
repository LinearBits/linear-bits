/** Icebreakers & pulse — a prompt to open with and a 1–5 mood check-in from everyone. */
import { useMemo, useState } from 'react';
import {
  EyeOffIcon,
  HeartPulseIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  ShuffleIcon,
  Trash2Icon,
} from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { forgetEcho, recallEcho, rememberEcho, useEchoVersion } from '../privateEcho';
import { useToolkitTool } from '../toolkitStore';
import { Btn, ConfirmBtn, EmptyState, PeerAvatar, RoomStrip, ToolHeader } from '../ui';
import {
  ICEBREAKER_CATEGORIES,
  icebreakerById,
  randomIcebreaker,
  type IcebreakerCategory,
} from './icebreakers';
import { MOOD_META, PULSE_TOOL, energyLabel, pulseAverage, type Mood } from './pulseLogic';
import { isImeComposing } from '@/lib/utils/keyboard';

const MOODS: Mood[] = [1, 2, 3, 4, 5];

function isEchoCheckin(value: unknown): value is { mood: Mood; word: string } {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as { word?: unknown }).word === 'string' &&
    [1, 2, 3, 4, 5].includes((value as { mood?: unknown }).mood as number)
  );
}

export function TeamPulse() {
  const runtime = useAppRuntime();
  const { state, dispatch, room } = useToolkitTool(PULSE_TOOL);
  const [category, setCategory] = useState<IcebreakerCategory | 'all'>('all');
  // null until the learner edits it, so a cleared field ('') is not "not set".
  const [draftWord, setDraftWord] = useState<string | null>(null);
  const prompt = icebreakerById(state.promptId);
  // An anonymous round reaches guests without ids: a guest reads its own
  // check-in back from what it sent.
  useEchoVersion(runtime);
  // Per room: round numbers repeat across rooms (and survive going solo), and an
  // echo from another room's round 1 read as a check-in this room never got.
  const echoKey = `pulse:${room.roomCode ?? 'solo'}:${state.round}`;
  // Still so once anonymity is turned off: an anonymous check-in keeps its stand-in key.
  const mine = state.checkins[room.selfId] ?? recallEcho(echoKey, isEchoCheckin, runtime);
  // Until edited, the field shows the word you already checked in with (also after a reload).
  const word = draftWord ?? mine?.word ?? '';
  const { avg, count } = pulseAverage(state.checkins);
  const distribution = useMemo(
    () =>
      MOODS.map(
        (mood) => Object.values(state.checkins).filter((item) => item.mood === mood).length,
      ),
    [state.checkins],
  );
  const maxBucket = Math.max(1, ...distribution);

  const shuffle = () =>
    dispatch({ type: 'setPrompt', promptId: randomIcebreaker(category, state.promptId).id });
  const checkin = (mood: Mood) => {
    const sent = { mood, word };
    if (state.anonymous) rememberEcho(echoKey, sent, runtime);
    dispatch({ type: 'checkin', ...sent });
  };

  return (
    <div className="tk-tool" role="region" aria-label="Icebreakers & pulse">
      <ToolHeader
        icon={HeartPulseIcon}
        badge="Icebreakers & pulse"
        title="Open the room, read the room"
        blurb="Pick a prompt to warm up, then everyone checks in with a mood and one word. Rounds archive so you can compare start and end."
        actions={
          room.isHost ? (
            <>
              <Btn
                aria-pressed={state.anonymous}
                onClick={() => dispatch({ type: 'setAnonymous', anonymous: !state.anonymous })}
              >
                <EyeOffIcon size={14} /> {state.anonymous ? 'Anonymous on' : 'Anonymous off'}
              </Btn>
              <Btn
                variant="primary"
                onClick={() => dispatch({ type: 'newRound' })}
                disabled={count === 0}
              >
                <RotateCcwIcon size={14} /> New round
              </Btn>
            </>
          ) : null
        }
      />
      <RoomStrip
        room={room}
        hint="Solo — browse prompts and try the check-in; go live to hear from everyone."
      />

      <div className="tk-columns">
        <div className="tk-stack">
          <section className="tk-prompt-card" aria-label="Icebreaker prompt">
            {room.isHost ? (
              <div className="tk-row is-between">
                <div className="tk-pills" role="radiogroup" aria-label="Prompt category">
                  <button
                    tabIndex={0}
                    type="button"
                    role="radio"
                    aria-checked={category === 'all'}
                    className={`tk-pill ${category === 'all' ? 'is-active' : ''}`}
                    onClick={() => setCategory('all')}
                  >
                    Any
                  </button>
                  {ICEBREAKER_CATEGORIES.map((item) => (
                    <button
                      tabIndex={0}
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={category === item.id}
                      className={`tk-pill ${category === item.id ? 'is-active' : ''}`}
                      onClick={() => setCategory(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <Btn size="sm" onClick={shuffle}>
                  <ShuffleIcon size={13} /> {prompt ? 'Another one' : 'Pick a prompt'}
                </Btn>
              </div>
            ) : null}
            <p className="tk-prompt-card__text">
              {prompt
                ? prompt.text
                : room.isHost
                  ? 'Pick a prompt to open the room.'
                  : 'Waiting for the facilitator to pick a prompt…'}
            </p>
            {prompt ? (
              <span className="tk-tag" style={{ alignSelf: 'flex-start' }}>
                {ICEBREAKER_CATEGORIES.find((item) => item.id === prompt.category)?.label}
              </span>
            ) : null}
          </section>

          <section className="tk-card" aria-label="Your check-in">
            <div className="tk-card-head">
              <h4>How are you arriving? · Round {state.round}</h4>
              {mine ? (
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    forgetEcho(echoKey, runtime);
                    dispatch({ type: 'retract' });
                  }}
                >
                  Clear mine
                </Btn>
              ) : null}
            </div>
            <div className="tk-mood-row" role="radiogroup" aria-label="Mood">
              {MOODS.map((mood) => (
                <button
                  tabIndex={0}
                  key={mood}
                  type="button"
                  role="radio"
                  aria-checked={mine?.mood === mood}
                  className={`tk-mood-btn ${mine?.mood === mood ? 'is-active' : ''}`}
                  // Named here: a narrow card hides the label text.
                  aria-label={MOOD_META[mood].label}
                  title={MOOD_META[mood].label}
                  onClick={() => checkin(mood)}
                >
                  <span aria-hidden>{MOOD_META[mood].emoji}</span>
                  <span>{MOOD_META[mood].label}</span>
                </button>
              ))}
            </div>
            <div className="tk-composer">
              <input
                className="tk-input"
                maxLength={24}
                placeholder="One word for today (optional)"
                aria-label="One word"
                value={word}
                onChange={(event) => setDraftWord(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !isImeComposing(event) && mine) checkin(mine.mood);
                }}
              />
              <Btn
                disabled={!mine || word.trim() === (mine?.word ?? '')}
                onClick={() => mine && checkin(mine.mood)}
              >
                <RefreshCwIcon size={13} /> Update word
              </Btn>
            </div>
          </section>
        </div>

        <div className="tk-stack">
          <section className="tk-card" aria-label="Room pulse">
            <div className="tk-stats">
              <div className="tk-stat">
                <span className="tk-stat__value">{count ? avg.toFixed(1) : '—'}</span>
                <span className="tk-stat__label">Average</span>
              </div>
              <div className="tk-stat">
                <span className="tk-stat__value">{count}</span>
                <span className="tk-stat__label">Checked in</span>
              </div>
            </div>
            <p className="tk-note" role="status">
              {energyLabel(avg)}
            </p>
            <div className="tk-mood-bars" aria-label="Mood distribution">
              {MOODS.map((mood, index) => (
                <span key={mood} style={{ display: 'contents' }}>
                  <span aria-hidden>{MOOD_META[mood].emoji}</span>
                  <span className="tk-bar">
                    <span
                      className="tk-bar__fill"
                      style={{ width: `${(distribution[index]! / maxBucket) * 100}%` }}
                    />
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{distribution[index]}</span>
                </span>
              ))}
            </div>
            {count === 0 ? (
              <EmptyState>No check-ins yet.</EmptyState>
            ) : (
              <div className="tk-row" aria-label="Check-ins">
                {Object.entries(state.checkins).map(([peerId, item]) => (
                  <span key={peerId} className="tk-checkin-chip">
                    {(state.anonymous || !item.name) && peerId !== room.selfId ? (
                      <span aria-hidden style={{ width: 22 }} />
                    ) : (
                      <PeerAvatar peer={{ id: peerId, name: item.name }} size={22} />
                    )}
                    <span aria-hidden>{MOOD_META[item.mood].emoji}</span>
                    {(state.anonymous || !item.name) && peerId !== room.selfId ? null : (
                      <strong>{peerId === room.selfId ? 'You' : item.name}</strong>
                    )}
                    {item.word ? (
                      <span style={{ color: 'var(--text-3)' }}>“{item.word}”</span>
                    ) : null}
                  </span>
                ))}
              </div>
            )}
          </section>

          {state.history.length > 0 ? (
            <section className="tk-card is-soft" aria-label="Earlier rounds">
              <div className="tk-card-head">
                <h4>Earlier rounds</h4>
                {room.isHost ? (
                  <ConfirmBtn
                    size="sm"
                    variant="ghost"
                    aria-label="Clear history"
                    confirmLabel="Clear?"
                    onConfirm={() => dispatch({ type: 'clearHistory' })}
                  >
                    <Trash2Icon size={12} />
                  </ConfirmBtn>
                ) : null}
              </div>
              <div className="tk-history-bars">
                {state.history.map((round) => (
                  <div
                    key={round.round}
                    className="tk-history-bar"
                    title={`Round ${round.round}: ${round.avg} avg from ${round.count}`}
                  >
                    <span style={{ fontWeight: 700, color: 'var(--text)' }}>{round.avg}</span>
                    <span
                      className="tk-history-bar__fill"
                      style={{ height: `${(round.avg / 5) * 44}px` }}
                    />
                    <span>R{round.round}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
