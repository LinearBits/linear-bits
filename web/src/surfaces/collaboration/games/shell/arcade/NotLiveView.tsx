import { lazy, type ReactNode } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import type { GamesSection } from '../../lib/navigation';
import type { GameDef } from '../types';
import { getTool, type ToolId } from '../tools/toolsCatalog';

const Lobby = lazy(() => import('../lobby/Lobby').then((m) => ({ default: m.Lobby })));
const GamesGallery = lazy(() =>
  import('../landing/GamesGallery').then((m) => ({ default: m.GamesGallery })),
);
const OpenGameSheet = lazy(() =>
  import('../landing/OpenGameSheet').then((m) => ({ default: m.OpenGameSheet })),
);
const ToolsGallery = lazy(() =>
  import('../tools/ToolsGallery').then((m) => ({ default: m.ToolsGallery })),
);

type NotLiveSurface = 'tools-gallery' | 'games-gallery' | 'open-game' | 'lobby';

/**
 * Which surface shows before a room is live. The open sheet outranks the room
 * code it just wrote to the URL, so the surface stays put across the connect
 * handshake (and keeps any open error). Otherwise invite links jump straight to
 * the join flow — the room decides the surface — and the Games section browses
 * its catalog first.
 */
export function notLiveSurface({
  pendingGame,
  prefillRoom,
  section,
  toolIntent,
  joiningWithCode,
}: {
  pendingGame: GameDef | null;
  prefillRoom?: string | undefined;
  section: GamesSection;
  toolIntent: ToolId | null;
  joiningWithCode: boolean;
}): NotLiveSurface {
  if (pendingGame) return 'open-game';
  if (prefillRoom) return 'lobby';
  if (section === 'tools') return toolIntent ? 'lobby' : 'tools-gallery';
  return joiningWithCode ? 'lobby' : 'games-gallery';
}

/** The frosted card the open-game sheet and the lobby sit in, with a hued glow. */
function SheetCard({
  label,
  tone,
  children,
}: {
  label: string;
  tone: 'violet' | 'cyan';
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="relative isolate mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-[var(--hpad,1rem)] py-[var(--erp-section-gap,1rem)]"
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-6 top-6 h-24 rounded-full blur-3xl',
          tone === 'violet'
            ? 'bg-violet-400/10 dark:bg-violet-300/15'
            : 'bg-cyan-400/10 dark:bg-cyan-300/15',
        )}
      />
      <section className="ws-scroll relative z-10 my-auto flex max-h-full flex-col overflow-y-auto rounded-[2rem] border border-edge bg-panel/72 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur-xl [padding-bottom:env(safe-area-inset-bottom)] dark:shadow-[0_24px_90px_rgba(0,0,0,0.36)]">
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent to-transparent',
            tone === 'violet' ? 'via-violet-300/70' : 'via-cyan-300/70',
          )}
        />
        {children}
      </section>
    </section>
  );
}

export function NotLiveView({
  prefillRoom,
  section,
  toolIntent,
  pendingGame,
  joiningWithCode,
  onOpenTool,
  onPickGame,
  onOpeningGame,
  onJoinWithCode,
  onBackToGallery,
  onBackFromLobby,
}: {
  prefillRoom?: string | undefined;
  section: GamesSection;
  toolIntent: ToolId | null;
  pendingGame: GameDef | null;
  joiningWithCode: boolean;
  onOpenTool: (t: ToolId) => void;
  onPickGame: (game: GameDef) => void;
  onOpeningGame: (game: GameDef) => void;
  onJoinWithCode: () => void;
  onBackToGallery: () => void;
  onBackFromLobby: () => void;
}) {
  const t = useArcadeStrings();
  const view = notLiveSurface({ pendingGame, prefillRoom, section, toolIntent, joiningWithCode });

  if (view === 'tools-gallery') {
    return (
      <section
        aria-label={t.tools.title}
        className="ws-scroll relative isolate flex min-h-0 w-full flex-1 flex-col overflow-y-auto"
      >
        <ToolsGallery onOpen={onOpenTool} />
      </section>
    );
  }

  if (view === 'games-gallery') {
    return (
      <section
        aria-label={t.gallery.title}
        className="relative isolate flex min-h-0 w-full flex-1 flex-col"
      >
        <GamesGallery onOpen={onPickGame} onJoinWithCode={onJoinWithCode} />
      </section>
    );
  }

  if (view === 'open-game' && pendingGame) {
    return (
      <SheetCard label={t.gallery.openEyebrow} tone="violet">
        <OpenGameSheet game={pendingGame} onOpening={onOpeningGame} onBack={onBackToGallery} />
      </SheetCard>
    );
  }

  return (
    <SheetCard label={t.header.games} tone="cyan">
      <Lobby
        prefillRoom={prefillRoom}
        tool={getTool(toolIntent)?.id ?? null}
        initialTab={joiningWithCode ? 'join' : 'create'}
        onBack={joiningWithCode ? onBackToGallery : onBackFromLobby}
      />
    </SheetCard>
  );
}
