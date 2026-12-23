import { useContext, type ReactNode } from 'react';
import { Gamepad2Icon } from 'lucide-react';
import type { Item } from '@/content/types';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';
import {
  ProblemRecallDojoContext,
  SharedRecallDojoItemContext,
  useProblemGameOnlyDojoLaunch,
  useProblemRecallDojo,
} from './ProblemRecallDojoContext';

type DojoProviderItem = Parameters<typeof useProblemGameOnlyDojoLaunch>[0];

export function ProblemRecallDojoProvider({ children }: { children: ReactNode }) {
  const { item } = useCanvasStatic();
  const sharedItemId = useContext(SharedRecallDojoItemContext);
  // A shared provider above already serves this problem's dojo api.
  if (sharedItemId === item.id) return <>{children}</>;
  return <ProblemRecallDojoState item={item}>{children}</ProblemRecallDojoState>;
}

/** One Recall Dojo api for every surface below that shows `item`. */
export function SharedProblemRecallDojoProvider({
  item,
  children,
}: {
  item: DojoProviderItem;
  children: ReactNode;
}) {
  return (
    <ProblemRecallDojoState item={item}>
      <SharedRecallDojoItemContext.Provider value={item.id}>
        {children}
      </SharedRecallDojoItemContext.Provider>
    </ProblemRecallDojoState>
  );
}

function ProblemRecallDojoState({
  item,
  children,
}: {
  item: DojoProviderItem;
  children: ReactNode;
}) {
  const api = useProblemGameOnlyDojoLaunch(item);
  return (
    <ProblemRecallDojoContext.Provider value={api}>{children}</ProblemRecallDojoContext.Provider>
  );
}

/** Opens this problem's OWN hands-on keyboard arcade game. */
export function ProblemGameDojoChip({
  className,
  iconOnly = true,
}: {
  className?: string | undefined;
  iconOnly?: boolean;
}) {
  const { game } = useProblemRecallDojo();
  if (!game.hasGame) return null;

  const noun = 'Game Dojo';
  const label = game.locked
    ? `${noun} — ${game.lockedHint}`
    : `Open ${noun} — ${game.completedLevels} of ${game.totalLevels} levels complete`;

  return (
    <Tooltip label={label}>
      <button
        tabIndex={!game.canPlay && !game.locked ? -1 : 0}
        type="button"
        // Locked is NOT disabled: the click opens the standard access dialog
        // (sign-in or Pro). Disabled is reserved for "nothing to open".
        disabled={!game.canPlay && !game.locked}
        aria-label={label}
        aria-pressed={game.open || undefined}
        onClick={game.openGame}
        className={cn(
          'problem-game-dojo-chip nodrag inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-edge bg-panel/80 px-2.5 text-[length:var(--fs-xs)] font-medium text-ink2 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          iconOnly && 'open-dojo-button open-dojo-button--icon grid px-0',
          game.aced && 'text-good',
          !game.canPlay && !game.locked && 'cursor-not-allowed opacity-60',
          game.locked && PRO_LOCK_HOST,
          className,
        )}
      >
        <Gamepad2Icon className="h-3.5 w-3.5" aria-hidden />
        {game.locked ? <ProLockBadge /> : null}
        {iconOnly ? null : (
          <>
            <span>Game</span>
            <span className="font-mono text-ink3">{game.badge}</span>
          </>
        )}
      </button>
    </Tooltip>
  );
}

/**
 * Self-contained Game Dojo chip for surfaces outside the canvas provider
 * (e.g. the standalone problem page's surface bar): it builds the launch api
 * from the item itself and hosts its own locked-access popover.
 */
export function ProblemGameDojoLauncher({
  item,
  className,
  iconOnly = true,
}: {
  item: Pick<Item, 'id' | 'pluginId' | 'title' | 'difficulty'>;
  className?: string;
  iconOnly?: boolean;
}) {
  const api = useProblemGameOnlyDojoLaunch(item);
  if (!api.game.hasGame) return null;
  return (
    <ProblemRecallDojoContext.Provider value={api}>
      <ProblemGameDojoChip iconOnly={iconOnly} className={className} />
    </ProblemRecallDojoContext.Provider>
  );
}

/** Game chip from one launch API — for surfaces outside the canvas. */
export function ProblemDojoLaunchers({
  item,
  className,
  iconOnly = true,
}: {
  item: Pick<Item, 'id' | 'pluginId' | 'title' | 'difficulty'>;
  className?: string;
  iconOnly?: boolean;
}) {
  const api = useProblemGameOnlyDojoLaunch(item);
  if (!api.game.hasGame) return null;
  return (
    <ProblemRecallDojoContext.Provider value={api}>
      <span className={cn('problem-dojo-launchers inline-flex items-center gap-0.5', className)}>
        <ProblemGameDojoChip iconOnly={iconOnly} />
      </span>
    </ProblemRecallDojoContext.Provider>
  );
}
