/**
 * Bottom dock shown while a game is staged on the hub canvas: ready-up,
 * session standings, and the host's start / unstage controls. Works as a
 * bottom sheet on phones and a floating card on wide screens.
 */
import { useId } from 'react';
import { ArrowLeftIcon, EyeIcon, PlayIcon, TrophyIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { usePlayCue } from '../../lib/utils/audio';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { useRoomComms } from '@linearbits/realtime';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor } from '../gamePresentation';
import { Glyph, TouchButton } from '../ui/gamesUi';
import { Avatar } from '../../design/components/Avatar';
import { patchRoomState } from '../room/roomState';

/** Wall-clock ms from host start until countdown reaches GO (3 × 700ms ticks). */
const COUNTDOWN_MS = 2100;

/** The glass "Change game" pill shared by the stage dock and the live match bar. */
export const GLASS_PILL_BUTTON =
  'inline-flex min-h-9 shrink-0 touch-manipulation items-center gap-1 rounded-2xl border border-edge bg-panel/70 px-2.5 text-xs font-bold text-ink2 shadow-sm transition hover:bg-panel hover:text-ink motion-reduce:transition-none';

export function StageDock({
  game,
  readyShortcut = false,
}: {
  game: GameDef;
  /** The hub's R key toggles ready here (desktop keyboards). */
  readyShortcut?: boolean;
}) {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { players, playerCount, role, isSpectator, sharedState, publishState, capacity } =
    useGameRoom();
  const { ready, setReady, readyIds } = useRoomComms();
  const titleId = useId();
  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const isHost = role === 'host';
  const color = gameAccentColor(game);
  // NOTE: the per-staged-game ready reset lives in HubView (one canonical
  // effect keyed on the staged game id) — every ready surface shares it.

  const enoughPlayers = playerCount >= cap.min && playerCount <= cap.max;
  const allReady = players.length > 0 && players.every((p) => readyIds.has(p.id));
  const canStart = isHost && enoughPlayers && allReady;

  const start = () => {
    if (playerCount > cap.max) return;
    playCue('countdown');
    // Host-authoritative countdown end so every client mounts the match together.
    publishState(
      patchRoomState(sharedState, {
        started: true,
        matchStartAt: Date.now() + COUNTDOWN_MS,
      }),
    );
  };

  const unstage = () => {
    playCue('click');
    publishState(patchRoomState(sharedState, { game: null, started: false }));
  };

  return (
    <section
      aria-labelledby={titleId}
      className="game-stage-dock pointer-events-auto w-full rounded-[1.75rem] border border-edge bg-panel p-4 shadow-[0_24px_70px_rgba(15,23,42,0.22)] gn-fadein"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-edge shadow-sm"
          style={{ background: `${color}22`, color }}
        >
          <Glyph markup={game.glyph} className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="m-0 truncate text-base font-black tracking-tight text-ink">
            {meta.title}
          </h2>
          <p className="truncate text-xs font-medium text-ink3">{meta.tagline}</p>
        </div>
        {isHost ? (
          <button
            tabIndex={0}
            type="button"
            onClick={unstage}
            className={cn(focusRing, GLASS_PILL_BUTTON)}
          >
            <ArrowLeftIcon aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />{' '}
            {t.room.changeGame}
          </button>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col items-center gap-2.5">
        {isSpectator ? (
          <SpectatorControls />
        ) : (
          <TouchButton
            variant={ready ? 'good' : 'accentSoft'}
            size="md"
            onClick={() => {
              playCue('click');
              setReady(!ready);
            }}
            className="w-full max-w-xs"
            aria-keyshortcuts={readyShortcut ? 'r' : undefined}
          >
            {ready ? `${t.room.ready} ✓` : t.room.readyUp}
          </TouchButton>
        )}

        <div role="status" className="flex justify-center">
          {!enoughPlayers ? (
            <p className="text-xs font-semibold text-ink3">
              {playerCount < cap.min
                ? t.room.needMorePlayers(cap.min - playerCount)
                : t.room.tooManyPlayers(cap.max)}
            </p>
          ) : allReady ? (
            <p className="rounded-full border border-good/30 bg-goodbg px-3 py-1 text-xs font-black text-good">
              {t.room.everyoneReady}
            </p>
          ) : (
            <p className="text-xs font-semibold text-ink3">{t.room.waitingForPlayers}</p>
          )}
        </div>

        {isHost ? (
          <TouchButton
            variant="primary"
            size="md"
            disabled={!canStart}
            onClick={start}
            icon={<PlayIcon aria-hidden="true" className="h-4 w-4" />}
            className="w-full max-w-xs"
          >
            {t.room.start}
          </TouchButton>
        ) : null}

        <SessionStandings />

        <p className="text-[length:var(--fs-tight)] font-semibold text-ink3">
          {t.room.playersHere(playerCount, capacity)}
        </p>
      </div>
    </section>
  );
}

function SpectatorControls() {
  const t = useArcadeStrings();
  const { playerCount, capacity, requestSeat } = useGameRoom();
  const seatFree = playerCount < capacity;
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel/70 px-3 py-1 text-sm font-bold text-ink2 shadow-sm">
        <EyeIcon aria-hidden="true" className="h-4 w-4" /> {t.room.spectating}
      </span>
      {seatFree ? (
        <TouchButton variant="accentSoft" size="md" onClick={() => requestSeat('player')}>
          {t.room.joinAsPlayer}
        </TouchButton>
      ) : (
        <span className="text-xs text-ink3">{t.room.seatsFull}</span>
      )}
    </div>
  );
}

/** Running win tally across the room's matches this session. */
export function SessionStandings() {
  const t = useArcadeStrings();
  const { players } = useGameRoom();
  const { standings } = useRoomComms();
  const headingId = useId();
  const total = Object.values(standings).reduce((a, b) => a + b, 0);
  if (total === 0) return null;

  const ranked = [...players]
    .map((p) => ({ p, wins: standings[p.id] ?? 0 }))
    .sort((a, b) => b.wins - a.wins);

  const topWins = ranked[0]?.wins ?? 0;

  return (
    <div className="game-standings w-full rounded-3xl border border-edge bg-panel/70 p-3 text-start shadow-sm">
      <p id={headingId} className="mb-2 text-xs font-black uppercase tracking-widest text-ink3">
        {t.room.standings}
      </p>
      <ol aria-labelledby={headingId} className="m-0 flex list-none flex-col gap-2 p-0">
        {ranked.map(({ p, wins }, i) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <span className="grid w-5 place-items-center text-sm">
              {wins > 0 && wins === topWins && i === 0 ? (
                <TrophyIcon
                  role="img"
                  aria-label={String(i + 1)}
                  className="h-3.5 w-3.5 text-amber-500"
                />
              ) : (
                <span className="erp-num text-xs font-black text-ink3">{i + 1}</span>
              )}
            </span>
            <Avatar seed={p.id} name={p.name} size={22} />
            <span className="min-w-0 flex-1 truncate font-bold text-ink">{p.name}</span>
            <span className="erp-num font-black text-[var(--eg-brand-ink)]">{wins}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
