import { Gamepad2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { dojoGameIdForPattern, dojoGameIdForPatternRefs } from '@/content/dojo/patternDojoMap';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { openDojo } from '@/store/dojo/dojoDialogStore';

export interface OpenDojoButtonProps {
  /** Pattern lesson / card id. */
  patternId?: string | null;
  /** Problem pattern refs — first mapped wins when patternId is absent. */
  patternRefs?: ReadonlyArray<{ id: string } | string> | null;
  /** Explicit game id override. */
  gameId?: string | null;
  className?: string;
  /** Compact icon-only control (panel headers). */
  iconOnly?: boolean;
  label?: string;
}

/** Feature-flagged Game Dojo launcher for pattern chrome. Hidden when unmapped. */
export function OpenDojoButton({
  patternId,
  patternRefs,
  gameId: gameIdProp,
  className,
  iconOnly = false,
  label,
}: OpenDojoButtonProps) {
  const runtime = useAppRuntime();
  const dojoEnabled = useFeatureFlag('dojo');
  // Every game sits behind the `games` plan feature; the dialog shows the wall.
  const gamesLocked = useFeaturePlanAccess('games').locked;
  const gameId =
    gameIdProp?.trim() || dojoGameIdForPattern(patternId) || dojoGameIdForPatternRefs(patternRefs);
  const game = gameId ? getDojoGame(gameId) : undefined;

  if (!dojoEnabled || !gameId || !game) return null;

  const tip = `Open ${game.title}`;
  const visibleLabel = label ?? 'Game Dojo';
  const lockedTip = gamesLocked ? `${tip}${PRO_LOCK_SR_SUFFIX}` : tip;

  return (
    <Tooltip label={lockedTip}>
      <button
        tabIndex={0}
        type="button"
        aria-label={lockedTip}
        data-plan-locked={gamesLocked ? '' : undefined}
        onClick={() => openDojo({ gameId }, runtime)}
        className={cn(
          'nodrag inline-flex items-center gap-1.5 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-bg',
          iconOnly
            ? 'open-dojo-button open-dojo-button--icon grid place-items-center'
            : 'h-8 border border-edge bg-panel/80 px-2.5 text-[length:var(--fs-xs)] font-medium text-ink2 hover:bg-panel2 hover:text-ink',
          className,
        )}
      >
        <ProLockGlyph locked={gamesLocked}>
          <Gamepad2Icon
            className={cn('shrink-0', iconOnly ? 'h-[1.15rem] w-[1.15rem]' : 'h-3.5 w-3.5')}
            aria-hidden
          />
        </ProLockGlyph>
        {iconOnly ? null : <span>{visibleLabel}</span>}
      </button>
    </Tooltip>
  );
}
