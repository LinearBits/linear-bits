import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2Icon } from 'lucide-react';
import { Btn } from '@linearbits/sdk/ui';
import { PageFrame } from '@linearbits/sdk/ui';
import { LoadFailed } from '@linearbits/sdk/ui';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { getArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { RoomCommsProvider } from '@linearbits/realtime';
import { entrySection, type GamesSection } from '../../lib/navigation';
import { useGamesNav } from '../../lib/navigation/GamesNav';
import { useSoundMuted } from '../ui/hooks';
import { ArcadeHeader } from './ArcadeHeader';
import { RoomCommsSounds } from './RoomCommsSounds';
import type { RoomState } from '../room/roomState';
import { getGame } from '../registry';
import type { GameDef } from '../types';
import { isToolId, type ToolId } from '../tools/toolsCatalog';
import { NotLiveView } from './NotLiveView';

const HubView = lazy(() => import('../hub').then((m) => ({ default: m.HubView })));
const ProgressOverlay = lazy(() =>
  import('../post-match/ProgressOverlay').then((m) => ({ default: m.ProgressOverlay })),
);
const ToolStage = lazy(() => import('../tools/ToolStage').then((m) => ({ default: m.ToolStage })));

function SurfaceSpinner({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-ink3"
    >
      <span
        aria-hidden="true"
        className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--eg-brand)] border-t-transparent motion-reduce:animate-none"
      />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  );
}

/**
 * Live arcade screen: the catalog, a lobby, or a live room, inside the page
 * frame. Which one opens comes from the page (`GamesNav.entry`); the live room
 * rides along in `?room=` so the connection never changes screens.
 */
export function ArcadeView() {
  const nav = useGamesNav();
  const { entry, linkedRoom } = nav;
  const { locale, canChangeLocale } = useGamesLocale();
  const t = useMemo(() => getArcadeStrings(locale), [locale]);
  const {
    status,
    room,
    role,
    self,
    capacity,
    playerCount,
    spectatorCount,
    disconnect,
    reconnecting,
    sharedState,
  } = useGameRoom();
  const [prefillRoom, setPrefillRoom] = useState<string | undefined>(linkedRoom);
  const [muted, toggleMuted] = useSoundMuted();
  const [showProgress, setShowProgress] = useState(false);

  const section: GamesSection = entrySection(entry);
  const [toolIntent] = useState<ToolId | null>(entry.screen === 'tool' ? entry.tool : null);
  // The game picked in the catalog (`/games/play/<id>`): `pendingGame` drives the
  // open sheet, `gameIntent` survives the connect handshake so the hub can stage it.
  const [pendingGame, setPendingGame] = useState<GameDef | null>(() =>
    entry.screen === 'play' && entry.gameId ? (getGame(entry.gameId) ?? null) : null,
  );
  const [gameIntent, setGameIntent] = useState<string | null>(null);
  const [joiningWithCode, setJoiningWithCode] = useState(false);

  // Invite links and back/forward change the room the address names.
  useEffect(() => {
    setPrefillRoom(linkedRoom);
  }, [linkedRoom]);

  const open = status === 'open';
  const live = open || reconnecting;

  // Which surface a live room shows: host-authoritative `tool` (from shared
  // state) wins. Only the HOST falls back to its local `toolIntent`, and only to
  // cover the brief window before it publishes that tool. A guest must NEVER use
  // `toolIntent` — the tools lobby's Join tab can land in any room, so a stale
  // intent would otherwise render the poker canvas over a real games room.
  const ss = sharedState as RoomState | null;
  const rawTool = ss?.tool ?? null;
  const activeTool: ToolId | null = isToolId(rawTool)
    ? rawTool
    : role === 'host'
      ? toolIntent
      : null;
  // Until `welcome` arrives (self resolves), a guest doesn't yet know the surface
  // — show a neutral placeholder. Once self is set, sharedState reflects the
  // server's real state (null == a games room), so we can route confidently.
  const surfaceKnown = role === 'host' || self !== null;

  // Planning Poker is not a room tool here: the gallery links to the
  // platform's one Planning Poker (`/interview?tool=poker`).
  const stageTool = activeTool;

  // A failed open leaves no room to stage into — drop the intent so a later
  // room can't inherit it.
  useEffect(() => {
    if (gameIntent && !live && status !== 'connecting') setGameIntent(null);
  }, [gameIntent, live, status]);

  // Leaving a games room on purpose lands back in the catalog, and the dead room
  // leaves the URL with it. Only `disconnect()` reports 'idle', so a dropped
  // connection still falls through to the lobby with its code and error intact.
  const wasInGamesRoom = useRef(false);
  useEffect(() => {
    if (live) {
      wasInGamesRoom.current = stageTool === null;
      // The catalog step is over — retire it so the exit above has somewhere
      // to land instead of the sheet that opened this room.
      setPendingGame(null);
      setJoiningWithCode(false);
      return;
    }
    if (!wasInGamesRoom.current || status !== 'idle') return;
    wasInGamesRoom.current = false;
    // Invite-link visitors still hold the code they arrived on; keeping it would
    // pin them to the join lobby instead of the catalog.
    setPrefillRoom(undefined);
    nav.go({ section: 'games' });
  }, [live, status, stageTool, nav]);

  const leaveRoom = () => {
    nav.clearRoom();
    disconnect();
  };

  const pageTitle = stageTool
    ? t.tools.timerName
    : live || section === 'games'
      ? t.header.games
      : toolIntent === 'shared-timer'
        ? t.tools.timerName
        : t.tools.title;

  return (
    <PageFrame
      icon={Gamepad2Icon}
      title={pageTitle}
      fill
      actions={
        <ArcadeHeader
          canChangeLocale={canChangeLocale}
          muted={muted}
          room={room}
          open={open}
          reconnecting={reconnecting}
          live={live}
          playerCount={playerCount}
          capacity={capacity}
          spectatorCount={spectatorCount}
          labels={{
            leaveRoom: t.header.leaveRoom,
            profile: t.profile.title,
            playersHere: t.room.playersHere,
            watching: t.room.spectatorCount,
          }}
          onToggleMuted={toggleMuted}
          onDisconnect={leaveRoom}
          onOpenProfile={() => setShowProgress(true)}
          progressOpen={showProgress}
          onShowShortcuts={
            live && !activeTool
              ? () => window.dispatchEvent(new CustomEvent('games:show-shortcuts'))
              : undefined
          }
        />
      }
    >
      {live ? (
        <section
          aria-label={stageTool ? t.tools.title : t.header.games}
          className="relative isolate flex min-h-0 w-full flex-1 flex-col"
        >
          {reconnecting ? <ReconnectingBanner label={t.header.reconnecting} /> : null}
          <RoomCommsProvider>
            <RoomCommsSounds />
            <PanelBoundary
              what="the room"
              resetKeys={[room, stageTool, ss?.game ?? null]}
              title={t.room.surfaceCrashed}
              hint={t.status.crashHint}
              retryLabel={t.status.retry}
              fallbackClassName="w-full"
              focusOnCrash
            >
              <Suspense fallback={<SurfaceSpinner label={t.lobby.joining} />}>
                {stageTool ? (
                  <ToolStage tool={stageTool} />
                ) : surfaceKnown ? (
                  <HubView
                    initialGameId={gameIntent}
                    onInitialGameConsumed={() => setGameIntent(null)}
                  />
                ) : (
                  <SurfaceSpinner label={t.lobby.joining} />
                )}
              </Suspense>
            </PanelBoundary>
          </RoomCommsProvider>
        </section>
      ) : (
        <PanelBoundary
          what="the arcade"
          resetKeys={[section, toolIntent, pendingGame, prefillRoom, joiningWithCode]}
          title={t.header.arcadeCrashed}
          hint={t.status.crashHint}
          retryLabel={t.status.retry}
          fallbackClassName="w-full"
          focusOnCrash
        >
          <Suspense fallback={<SurfaceSpinner label={t.header.games} />}>
            <NotLiveView
              prefillRoom={prefillRoom}
              section={section}
              toolIntent={toolIntent}
              pendingGame={pendingGame}
              joiningWithCode={joiningWithCode}
              onOpenTool={(tool) => nav.go({ tool })}
              onPickGame={(game) => nav.go({ gameId: game.id })}
              onOpeningGame={(game) => setGameIntent(game.id)}
              onJoinWithCode={() => setJoiningWithCode(true)}
              onBackToGallery={() => {
                setJoiningWithCode(false);
                if (pendingGame || entry.screen !== 'games') nav.go({ section: 'games' });
              }}
              onBackFromLobby={() => nav.go({ section })}
            />
          </Suspense>
        </PanelBoundary>
      )}

      {showProgress ? (
        <PanelBoundary
          what="the progress panel"
          fallbackClassName="fixed bottom-4 end-4 z-40 w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius)] shadow-lg"
          fallback={(retry) => (
            <LoadFailed
              title={t.profile.loadError}
              onRetry={retry}
              retryLabel={t.status.retry}
              action={<Btn onClick={() => setShowProgress(false)}>{t.header.close}</Btn>}
            />
          )}
        >
          <Suspense fallback={null}>
            <ProgressOverlay onClose={() => setShowProgress(false)} />
          </Suspense>
        </PanelBoundary>
      ) : null}
    </PageFrame>
  );
}

function ReconnectingBanner({ label }: { label: string }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-2 z-40 flex justify-center px-4"
      role="status"
    >
      <span className="flex items-center justify-center gap-2 rounded-2xl border border-warn/30 bg-warnbg px-3 py-2 text-sm font-semibold text-warn shadow-lg backdrop-blur">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 animate-pulse rounded-full bg-warn shadow-[0_0_18px_rgba(251,191,36,0.75)] motion-reduce:animate-none"
        />
        {label}
      </span>
    </div>
  );
}
