/**
 * The one step between browsing the catalog and playing: name yourself, then
 * open the game. A room is created around that single choice — no second player
 * required — and the hub holds it until the others arrive.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, ClockIcon, UsersIcon } from 'lucide-react';
import { PageStack } from '@linearbits/sdk/ui';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useGamesNav } from '../../lib/navigation/GamesNav';
import { readLobbyPlayerName, writeLobbyPlayerName } from '../../store/games/lobbyPrefs';
import { preparePlayer, useAuth } from '../auth';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { fetchNewRoomCode, hasConfiguredServer } from '@linearbits/realtime';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor, gameEmoji, gameHowToPlay } from '../gamePresentation';
import { GameArt } from '../hub/gameArt';
import { CategoryBadge, TouchButton } from '../ui/gamesUi';
import { LobbyError, NameField } from '../lobby/lobbyParts';

export function OpenGameSheet({
  game,
  onOpening,
  onBack,
}: {
  game: GameDef;
  /** Fired the moment the room is being created, so the hub can stage this game. */
  onOpening: (game: GameDef) => void;
  onBack: () => void;
}) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const { connect, status, error } = useGameRoom();
  const auth = useAuth();
  const nav = useGamesNav();
  const [name, setName] = useState(() => readLobbyPlayerName() || auth.profile?.display_name || '');
  const [openError, setOpenError] = useState<string | null>(null);
  // Held from the first tap until the socket takes over, so a slow room-code
  // fetch can't be double-submitted into two rooms.
  const [opening, setOpening] = useState(false);
  const openingRef = useRef(false);

  const meta = useMemo(() => localizedGameMeta(game, locale), [game, locale]);
  const cap = gameCapacity(game);
  const color = gameAccentColor(game);
  const trimmed = name.trim();
  const nameOk = trimmed.length > 0;
  const busy = opening || status === 'connecting';
  const bannerError =
    openError ?? (error && (status === 'error' || status === 'full') ? error : null);

  // The room never came up — release the button so the visitor can try again.
  useEffect(() => {
    if (status === 'error' || status === 'full' || status === 'closed') {
      openingRef.current = false;
      setOpening(false);
    }
  }, [status]);

  const open = async () => {
    if (!nameOk || busy || openingRef.current) return;
    openingRef.current = true;
    setOpenError(null);
    setOpening(true);
    try {
      writeLobbyPlayerName(trimmed);
      await preparePlayer(auth, trimmed);
      const code = await fetchNewRoomCode();
      nav.showRoom(code);
      onOpening(game);
      connect(code, trimmed, { capacity: cap.max });
    } catch (e) {
      openingRef.current = false;
      setOpening(false);
      setOpenError(e instanceof Error ? e.message : t.gallery.openError);
    }
  };

  return (
    <PageStack tight className="ws-scroll mx-auto w-full max-w-md overflow-y-auto p-4 sm:p-5">
      <button
        tabIndex={0}
        type="button"
        onClick={onBack}
        className={cn(
          focusRing,
          '-mb-0.5 inline-flex min-h-8 w-fit items-center gap-1 rounded-lg text-xs font-black text-ink3 transition hover:text-ink motion-reduce:transition-none',
        )}
      >
        <ArrowLeftIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        {t.gallery.backToGames}
      </button>

      <div
        className="relative overflow-hidden rounded-[1.5rem] border shadow-[0_16px_44px_rgba(8,47,73,0.18)]"
        style={{ borderColor: `${color}44` }}
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden">
          <GameArt gameId={game.id} className="absolute inset-0 h-full w-full" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
          />
          <div className="absolute inset-x-0 top-0 p-3">
            <span className="rounded-full bg-black/40 px-2.5 py-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.2em] text-white/90 backdrop-blur">
              {t.gallery.openEyebrow}
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5">
            <h2 className="text-2xl font-black leading-none tracking-tight text-white drop-shadow-lg">
              {meta.title}
            </h2>
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-white/90 text-xl shadow-lg"
            >
              {gameEmoji(game.id)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 bg-panel p-3.5">
          <p className="text-sm font-medium leading-snug text-ink2">{meta.tagline}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {game.category ? <CategoryBadge category={game.category} /> : null}
            <span className="inline-flex items-center gap-1 rounded-full bg-panelup px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-ink3">
              <UsersIcon aria-hidden="true" className="h-3 w-3" />
              {t.picker.playerRange(cap.min, cap.max)}
              <span aria-hidden="true" className="text-ink3/50">
                ·
              </span>
              <ClockIcon aria-hidden="true" className="h-3 w-3" />
              {game.minutes}
            </span>
          </div>
          <p className="text-xs font-medium leading-relaxed text-ink3">
            {gameHowToPlay(game.id, locale, t.picker.defaultHowToPlay)}
          </p>
        </div>
      </div>

      {bannerError ? <LobbyError message={bannerError} /> : null}

      <p className="px-0.5 text-xs font-medium leading-snug text-ink3">{t.gallery.openSubtitle}</p>

      <NameField
        name={name}
        onChange={setName}
        label={t.lobby.yourName}
        onSubmit={() => void open()}
      />

      <TouchButton
        variant="primary"
        size="lg"
        busy={busy}
        disabled={!nameOk}
        onClick={() => void open()}
      >
        {busy ? t.gallery.opening : t.gallery.openButton}
      </TouchButton>

      <p className="text-center text-[length:var(--fs-2xs)] font-semibold text-ink3">
        {cap.min > 1 ? t.gallery.waitsForPlayers(cap.min) : t.gallery.playableSolo}
      </p>

      {!hasConfiguredServer() ? (
        <p className="text-center text-[length:var(--fs-2xs)] font-medium text-ink3">
          {t.lobby.lanHint}
        </p>
      ) : null}
    </PageStack>
  );
}
