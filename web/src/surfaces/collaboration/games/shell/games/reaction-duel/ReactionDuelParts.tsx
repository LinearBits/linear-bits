import { useRef } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import type { Peer } from '@linearbits/realtime';
import { Avatar } from '../../../design/components/Avatar';
import { Confetti, CountdownRing } from '../../ui/effects';
import { GameBody, ResultBanner, TouchButton } from '../../ui/gamesUi';
import { cn } from '@linearbits/shared/ui/cn';
import { BRAND_INK, BRAND_TILE, EYEBROW, FROST_CARD, TILE } from '../shared/chrome';
import { SpectatorNote, VsChip } from '../shared/GameChrome';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';
import {
  formatTap,
  isFalseStart,
  matchVerdict,
  orderByScore,
  rankedTaps,
  WIN_TARGET,
} from './logic';
import type { ReactionDuelStrings } from './strings';

/** idle: between rounds · armed: green pending · go: tap now · tapped: awaiting the field · result · over */
export type ReactionPhase = 'idle' | 'armed' | 'go' | 'tapped' | 'result' | 'over';

/** A per-round result the host broadcasts to everyone (players + spectators). */
export interface RoundResult {
  round: number;
  /** peerId → reaction time in ms (FALSE_START for a jump). */
  taps: Record<string, number>;
  /** Winning peerId, or null for a washed round (all false starts / tie). */
  winnerId: string | null;
  /** peerId → accumulated round wins after this round. */
  scores: Record<string, number>;
  over: boolean;
}

/** The end of a match: final ladder, verdict, every round's times, and a rematch. */
export function MatchOver({
  players,
  scores,
  results,
  myId,
  isSpectator,
  celebrate,
  strings,
  onRematch,
}: {
  players: Peer[];
  scores: Record<string, number>;
  results: RoundResult[];
  myId: string;
  isSpectator: boolean;
  celebrate: boolean;
  strings: ReactionDuelStrings;
  onRematch: () => void;
}) {
  const ordered = orderByScore(players, scores, myId);
  const { tone, winner } = matchVerdict(players, scores, myId, isSpectator);
  const title = !winner
    ? strings.matchTie
    : tone === 'win'
      ? strings.youWin
      : strings.peerWins(winner.name);
  const rematchRef = useRef<HTMLButtonElement>(null);
  useAnnounceResult(title);
  useReclaimFocus(rematchRef, !isSpectator);
  return (
    <GameBody>
      <div className="relative">
        <Confetti fire={celebrate} />
        <Ladder
          ordered={ordered}
          scores={scores}
          myId={myId}
          nPlayer={players.length > 2}
          strings={strings}
        />
      </div>
      <ResultBanner
        tone={tone}
        title={title}
        detail={<ScoreLine ordered={ordered} scores={scores} />}
      />
      {results.length > 0 ? (
        <History results={results} players={players} myId={myId} strings={strings} />
      ) : null}
      {!isSpectator ? (
        <TouchButton
          ref={rematchRef}
          variant="primary"
          size="md"
          className="w-full"
          onClick={onRematch}
        >
          {strings.playAgain}
        </TouchButton>
      ) : (
        <SpectatorNote>{strings.spectating}</SpectatorNote>
      )}
    </GameBody>
  );
}

export function TapZone({
  phase,
  myMs,
  goProgress,
  isSpectator,
  reduced,
  onTap,
  strings,
}: {
  phase: ReactionPhase;
  myMs: number | null;
  goProgress: number;
  isSpectator: boolean;
  reduced: boolean;
  onTap: () => void;
  strings: ReactionDuelStrings;
}) {
  const armed = phase === 'armed';
  const go = phase === 'go';
  const tapped = phase === 'tapped' || phase === 'result';
  const falseStart = myMs !== null && isFalseStart(myMs);

  let tone = cn(TILE, 'text-ink2 shadow-sm');
  if (armed)
    tone =
      'border-amber-300/50 bg-amber-50/90 text-amber-800 shadow-[0_18px_44px_rgba(245,158,11,0.14)] dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100';
  else if (go)
    tone =
      'border-emerald-300/60 bg-emerald-100/85 text-emerald-800 shadow-[0_22px_58px_rgba(5,150,105,0.18)] dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-emerald-100';
  else if (tapped)
    tone = falseStart
      ? 'border-red-300/45 bg-red-50/85 text-red-700 shadow-[0_18px_44px_rgba(220,38,38,0.14)] dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200'
      : 'border-cyan-300/45 bg-cyan-50/85 text-cyan-800 shadow-[0_18px_44px_rgba(8,145,178,0.14)] dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-100';

  let heading = strings.getReady;
  let sub = strings.tapWhenGreen;
  if (armed) {
    heading = strings.waitForGreen;
    sub = strings.doNotTapYet;
  } else if (go) {
    heading = strings.tapNow;
    sub = strings.now;
  } else if (tapped) {
    if (falseStart) {
      heading = strings.tooSoon;
      sub = strings.falseStartLose;
    } else {
      heading = strings.yourTime(formatTap(myMs, strings));
      sub = phase === 'result' ? strings.roundDone : strings.waitingForYou;
    }
  }

  const interactive = !isSpectator && (armed || go);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useReclaimFocus(buttonRef, interactive);

  return (
    <button
      tabIndex={!interactive ? -1 : 0}
      ref={buttonRef}
      type="button"
      onClick={onTap}
      disabled={!interactive}
      aria-label={heading}
      className={cn(
        'relative flex h-[clamp(5.5rem,26dvh,9rem)] w-full select-none touch-manipulation flex-col items-center justify-center gap-1',
        focusRing,
        'rounded-[1.75rem] border p-4 text-center transition active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100',
        'disabled:active:scale-100',
        go && !reduced && 'reaction-go-pop',
        falseStart && !reduced && 'reaction-shake',
        tone,
      )}
    >
      {go && !isSpectator ? (
        <span className="absolute end-3 top-3">
          <CountdownRing progress={goProgress} tone="good" size={30} />
        </span>
      ) : null}
      <span className="text-2xl font-black tracking-tight sm:text-3xl">{heading}</span>
      <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.14em] opacity-90">
        {sub}
      </span>
    </button>
  );
}

/**
 * Compact leaderboard row per player with best-of score pips. In 2-player mode
 * it reads like the original head-to-head scoreboard; with more players it
 * stacks the whole field.
 */
export function Ladder({
  ordered,
  scores,
  myId,
  nPlayer,
  strings,
}: {
  ordered: Peer[];
  scores: Record<string, number>;
  myId: string;
  nPlayer: boolean;
  strings: ReactionDuelStrings;
}) {
  if (!nPlayer) {
    // Classic two-player head-to-head layout.
    const me = ordered.find((p) => p.id === myId) ?? ordered[0];
    const other = ordered.find((p) => p.id !== myId) ?? ordered[1];
    return (
      <div
        className={cn(
          'flex items-center justify-center gap-3 rounded-[1.5rem] p-3 text-center',
          FROST_CARD,
        )}
      >
        <PlayerCell
          {...(me !== undefined ? { peer: me } : {})}
          name={strings.you}
          score={scores[me?.id ?? ''] ?? 0}
          mine
        />
        <VsChip label={strings.versus} />
        <PlayerCell
          {...(other !== undefined ? { peer: other } : {})}
          {...(other?.name !== undefined ? { name: other.name } : {})}
          score={scores[other?.id ?? ''] ?? 0}
        />
      </div>
    );
  }
  return (
    <ol role="list" className="flex flex-col gap-1.5">
      {ordered.map((p) => {
        const mine = p.id === myId;
        const s = scores[p.id] ?? 0;
        return (
          <li
            key={p.id}
            className={cn(
              'flex items-center gap-2.5 rounded-[1.35rem] border px-3 py-2 shadow-sm backdrop-blur',
              mine ? BRAND_TILE : TILE,
            )}
          >
            <Avatar seed={p.id} name={p.name} size={26} />
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-sm font-bold',
                mine ? BRAND_INK : 'text-ink',
              )}
            >
              {mine ? strings.you : p.name}
            </span>
            <Pips score={s} />
            <span className="w-5 text-end font-mono text-sm font-black tabular-nums text-ink2">
              {s}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PlayerCell({
  peer,
  name,
  score,
  mine,
}: {
  peer?: Peer;
  name?: string;
  score: number;
  mine?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
      {peer ? <Avatar seed={peer.id} name={peer.name} size={26} /> : null}
      <div className="max-w-full truncate text-xs font-bold text-ink">{name ?? '—'}</div>
      <div
        className={cn('font-mono text-xl font-black tabular-nums', mine ? BRAND_INK : 'text-ink2')}
      >
        {score}
      </div>
      <Pips score={score} />
    </div>
  );
}

/** Best-of progress pips: filled dots for round wins, up to WIN_TARGET. */
function Pips({ score }: { score: number }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-1">
      {Array.from({ length: WIN_TARGET }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-2 w-2 rounded-full',
            i < score ? 'bg-emerald-500 dark:bg-emerald-300' : 'bg-ink/15',
          )}
        />
      ))}
    </span>
  );
}

/** Millisecond readout for a resolved round, sorted fastest-first. */
export function RoundTimes({
  result,
  players,
  myId,
  strings,
}: {
  result: RoundResult;
  players: Peer[];
  myId: string;
  strings: ReactionDuelStrings;
}) {
  const rows = rankedTaps(result.taps, players);
  return (
    <span className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 font-mono text-sm">
      {rows.map((r) => (
        <span
          key={r.id}
          className={cn(
            r.id === result.winnerId
              ? 'font-black text-emerald-600 dark:text-emerald-200'
              : 'font-semibold text-ink3',
          )}
        >
          {r.id === myId ? strings.you : r.name}: {formatTap(r.ms, strings)}
        </span>
      ))}
    </span>
  );
}

/** Per-round history grid — one row per resolved round with each racer's time. */
function History({
  results,
  players,
  myId,
  strings,
}: {
  results: RoundResult[];
  players: Peer[];
  myId: string;
  strings: ReactionDuelStrings;
}) {
  const ordered = [...results].sort((a, b) => a.round - b.round);
  return (
    <section aria-label={strings.history} className={cn('rounded-[1.35rem] p-3', FROST_CARD)}>
      <p className={cn('mb-2 text-center', EYEBROW)}>{strings.history}</p>
      <ol role="list" className="flex flex-col gap-1.5">
        {ordered.map((res) => {
          const rows = rankedTaps(res.taps, players);
          return (
            <li
              key={res.round}
              className={cn(
                'flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs shadow-sm',
                TILE,
              )}
            >
              <span className="w-6 shrink-0 font-mono font-black text-ink3">
                <span className="sr-only">{strings.round(res.round + 1)}</span>
                <span aria-hidden="true">{res.round + 1}</span>
              </span>
              <span className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono">
                {rows.map((r) => (
                  <span
                    key={r.id}
                    className={cn(
                      r.id === res.winnerId
                        ? 'font-black text-emerald-600 dark:text-emerald-200'
                        : r.id === myId
                          ? 'font-bold text-ink2'
                          : 'font-semibold text-ink3',
                    )}
                  >
                    {r.id === myId ? strings.you : r.name}: {formatTap(r.ms, strings)}
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ScoreLine({ ordered, scores }: { ordered: Peer[]; scores: Record<string, number> }) {
  return (
    <span className="font-mono tabular-nums">
      {ordered.map((p) => scores[p.id] ?? 0).join(' – ')}
    </span>
  );
}
