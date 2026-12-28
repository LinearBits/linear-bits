/**
 * The live match surface. Arcade games keep their cozy centered arena;
 * board games (own locked xyflow viewport) get the full bleed with a
 * floating chat. A synchronized 3-2-1 runs before the game mounts.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { ConfirmDialog, focusRing } from '@linearbits/sdk/ui';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { usePlayCue } from '../../lib/utils/audio';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import type { GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor, gameEmoji } from '../gamePresentation';
import { CountdownRing } from '../ui/effects';
import { Roster } from '../room/Roster';
import { ChatDock } from '../room/ChatDock';
import { patchRoomState, type RoomState } from '../room/roomState';
import { GLASS_PILL_BUTTON } from './StageDock';

/** Must match StageDock COUNTDOWN_MS (3 × 700ms ticks before GO). */
const TICK_MS = 700;

export function PlayStage({ game }: { game: GameDef }) {
  const playCue = usePlayCue();
  const { locale, isRtl } = useGamesLocale();
  const t = useArcadeStrings();
  const { role, sharedState, publishState } = useGameRoom();
  const [confirmingChange, setConfirmingChange] = useState(false);
  const meta = localizedGameMeta(game, locale);
  const Component = game.Component;
  const isHost = role === 'host';
  const ss = (sharedState ?? {}) as RoomState;
  const matchStartAt = typeof ss.matchStartAt === 'number' ? ss.matchStartAt : null;
  const [counting, setCounting] = useState(() => {
    // Late joiners who arrive after the host timestamp skip straight to the match.
    if (matchStartAt != null && Date.now() >= matchStartAt) return false;
    return true;
  });
  const stageRef = useRef<HTMLDivElement>(null);
  // Games move focus to their first move only when focus is lost, so a stage that
  // still holds focus from the room transition hands it back before the game mounts.
  const finishCountdown = useCallback(() => {
    const stage = stageRef.current;
    if (stage && document.activeElement === stage) stage.blur();
    setCounting(false);
  }, []);
  const accent = gameAccentColor(game);
  const fullBleed = game.category === 'board';

  const landing = {
    ref: stageRef,
    role: 'region',
    'aria-label': meta.title,
    tabIndex: -1,
    'data-hub-landing': '',
  } as const;

  const match = (
    <PanelBoundary
      what={`the ${game.id} game`}
      resetKeys={[game.id]}
      bare
      title={t.room.matchCrashed}
      hint={t.room.matchCrashedHint}
      retryLabel={t.status.retry}
      focusOnCrash
    >
      <Component />
    </PanelBoundary>
  );

  const changeGame = () => {
    setConfirmingChange(false);
    playCue('click');
    publishState(
      patchRoomState(sharedState, { game: null, started: false, matchStartAt: undefined }),
    );
  };

  const topBar = (
    <div className="flex items-center justify-between gap-2 px-3 pt-2.5 sm:px-4">
      <Roster compact />
      {isHost ? (
        <button
          tabIndex={0}
          type="button"
          aria-haspopup="dialog"
          onClick={() => setConfirmingChange(true)}
          className={cn(focusRing, GLASS_PILL_BUTTON)}
        >
          <ArrowLeftIcon aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />{' '}
          {t.room.changeGame}
        </button>
      ) : null}
      <ConfirmDialog
        open={isHost && confirmingChange}
        title={t.room.changeGameConfirmTitle}
        body={t.room.changeGameConfirmBody}
        confirmLabel={t.room.changeGame}
        cancelLabel={t.room.changeGameConfirmCancel}
        dir={isRtl ? 'rtl' : 'ltr'}
        onConfirm={changeGame}
        onClose={() => setConfirmingChange(false)}
      />
    </div>
  );

  if (fullBleed) {
    return (
      <div
        {...landing}
        className="game-play-stage flex h-full min-h-0 w-full flex-col outline-none gn-fadein"
      >
        {topBar}
        {/* In-flow chat: the locked board viewport refits itself when the dock
            expands, so it never covers win cards or board controls. */}
        <div className="mt-2 px-3 sm:px-4">
          <ChatDock />
        </div>
        <div
          className="relative mt-2 min-h-0 flex-1 overflow-hidden border-t-2 bg-bg"
          style={{ borderColor: `${accent}44` }}
        >
          {counting ? (
            <div className="grid h-full place-items-center">
              <StartCountdown
                title={meta.title}
                emoji={gameEmoji(game.id)}
                accent={accent}
                matchStartAt={matchStartAt}
                onDone={finishCountdown}
              />
            </div>
          ) : (
            match
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      {...landing}
      className="game-play-stage ws-scroll h-full min-h-0 w-full overflow-y-auto outline-none gn-fadein"
    >
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 p-3 sm:p-4">
        {topBar}
        <div
          className="game-play-arena relative overflow-hidden rounded-[2rem] border-2 bg-gradient-to-b from-panel/90 to-panel/60 p-4 shadow-[0_24px_76px_rgba(15,23,42,0.12)] backdrop-blur sm:p-5"
          style={{
            borderColor: `${accent}44`,
            boxShadow: `0 4px 28px -10px ${accent}33`,
          }}
        >
          {counting ? (
            <StartCountdown
              title={meta.title}
              emoji={gameEmoji(game.id)}
              accent={accent}
              matchStartAt={matchStartAt}
              onDone={finishCountdown}
            />
          ) : (
            match
          )}
        </div>
        <ChatDock />
      </div>
    </div>
  );
}

/**
 * Pre-match 3-2-1 driven by the host's `matchStartAt` wall-clock timestamp in
 * shared room state so every client mounts the game together.
 */
function StartCountdown({
  title,
  emoji,
  accent,
  matchStartAt,
  onDone,
}: {
  title: string;
  emoji: string;
  accent?: string;
  matchStartAt: number | null;
  onDone: () => void;
}) {
  const playCue = usePlayCue();
  const startAtRef = useRef(matchStartAt ?? Date.now() + 3 * TICK_MS);
  if (matchStartAt != null) startAtRef.current = matchStartAt;

  const [n, setN] = useState(() =>
    Math.max(0, Math.ceil((startAtRef.current - Date.now()) / TICK_MS)),
  );
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const finishedRef = useRef(false);

  useEffect(() => {
    let lastShown = -1;
    let doneTimer: number | null = null;
    const id = window.setInterval(() => {
      const remaining = startAtRef.current - Date.now();
      if (remaining <= 0) {
        setN(0);
        window.clearInterval(id);
        if (!finishedRef.current) {
          finishedRef.current = true;
          playCue('go');
          doneTimer = window.setTimeout(() => onDoneRef.current(), 300);
        }
        return;
      }
      const next = Math.max(1, Math.ceil(remaining / TICK_MS));
      if (next !== lastShown) {
        lastShown = next;
        playCue('countdown');
        setN(next);
      }
    }, 100);

    return () => {
      window.clearInterval(id);
      if (doneTimer !== null) window.clearTimeout(doneTimer);
    };
  }, [playCue]);

  return (
    <div className="game-countdown flex flex-col items-center gap-3 py-8">
      <span
        key={n}
        aria-hidden={n > 0 || undefined}
        className="animate-countdown-pop grid h-16 w-16 place-items-center rounded-[1.5rem] bg-panel/70 text-4xl shadow-lg motion-reduce:animate-none"
      >
        {n > 0 ? emoji : 'GO'}
      </span>
      <CountdownRing progress={n / 3} size={64} tone="accent" label={n > 0 ? String(n) : '·'} />
      <p
        className="text-sm font-black uppercase tracking-[0.18em]"
        style={{ color: accent ?? 'var(--text-2)' }}
      >
        {title}
      </p>
    </div>
  );
}
