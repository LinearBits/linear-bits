import { useEffect, useMemo, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { Link } from 'react-router-dom';
import { RealtimeProfileContext } from '@linearbits/realtime';
import { PageKitProvider } from '@linearbits/sdk/ui';
import { isFeatureEnabled } from '@/lib/siteConfig';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { ensureReactFlowCssLoaded } from '@/styles/ensureWorkspaceCss';
import { GamesNavProvider } from '../lib/navigation/GamesNav';
import { GAMES_PATHS, type GamesEntry } from '../lib/navigation/gamesRoute';
import { ArcadeShellProvider, useWorkspace } from '../store/workspace';
import { ArcadeView } from './arcade/ArcadeView';
import { useAuth } from './auth';
import { GamesLocaleProvider, useGamesLocale } from './locale';
import { GameRoomProvider } from './net/useGameRoom';
import { getGame } from './registry';
import { gamesPageKitHost } from './pageKitHost';
import { ensureSoundConfig } from './soundConfig';
import { ToastProvider } from './ui/Toast';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import '../styles/games.css';

/** The arcade's scope: its styles, density, and reading direction stop at this box. */
function GamesScope({ children }: { readonly children: ReactNode }) {
  const { density } = useWorkspace();
  const { locale, isRtl } = useGamesLocale();
  return (
    <div
      data-games-density={density}
      dir={isRtl ? 'rtl' : 'ltr'}
      lang={locale}
      className="erp-games relative isolate flex min-h-0 min-w-0 flex-1 flex-col text-ink"
    >
      {children}
    </div>
  );
}

function GamesUnavailable() {
  return (
    <div className="grid min-h-0 flex-1 place-items-center p-8">
      <div role="status" className="max-w-md space-y-3 text-center">
        <h1 className="text-lg font-semibold text-ink">Games are unavailable</h1>
        <p className="text-sm text-ink2">
          The LinearBits games arcade is turned off right now, usually for maintenance. Please check
          back later.
        </p>
      </div>
    </div>
  );
}

/** Honors the Site Config `games` kill switch before any room connects. */
export function GamesRoot({ entry }: { readonly entry: GamesEntry }) {
  const { config } = useSiteConfig();
  if (!isFeatureEnabled(config, 'games')) return <GamesUnavailable />;
  if (entry.screen === 'play' && (!entry.gameId || !getGame(entry.gameId))) {
    return (
      <div className="grid min-h-0 flex-1 place-items-center p-8">
        <div className="max-w-md space-y-3 text-center">
          <h1 className="text-lg font-semibold text-ink">Game not found</h1>
          <p className="text-sm text-ink2">This game link may have changed.</p>
          <Link
            to={GAMES_PATHS.games}
            className="inline-flex rounded-sm text-sm font-semibold text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            Browse games
          </Link>
        </div>
      </div>
    );
  }
  return <GamesScreen entry={entry} />;
}

/**
 * One arcade screen. Each route mounts its own room connection, so a room
 * lives exactly as long as the screen it was opened on.
 */
function GamesScreen({ entry }: { readonly entry: GamesEntry }) {
  const runtime = useAppRuntime();
  const { userId } = useAuth();
  const realtimeProfile = useMemo(() => ({ userId }), [userId]);

  useCollabSurfaceRegistration({
    surface: 'games',
    title: entry.screen === 'play' && entry.gameId ? `Games · ${entry.gameId}` : 'Games Arcade',
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/games',
    ...(entry.screen === 'play' && entry.gameId ? { itemId: entry.gameId } : {}),
  });

  useEffect(() => {
    ensureSoundConfig(runtime);
    void ensureReactFlowCssLoaded();
  }, [runtime]);

  return (
    <PageKitProvider value={gamesPageKitHost}>
      <GamesNavProvider entry={entry}>
        <ArcadeShellProvider>
          <RealtimeProfileContext.Provider value={realtimeProfile}>
            <GameRoomProvider>
              <GamesLocaleProvider>
                <GamesScope>
                  <ToastProvider>
                    <ArcadeView />
                  </ToastProvider>
                </GamesScope>
              </GamesLocaleProvider>
            </GameRoomProvider>
          </RealtimeProfileContext.Provider>
        </ArcadeShellProvider>
      </GamesNavProvider>
    </PageKitProvider>
  );
}
