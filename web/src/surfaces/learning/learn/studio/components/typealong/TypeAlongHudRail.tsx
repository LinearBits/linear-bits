/**
 * Compact Type-along HUD for Run's guided workspace — progress, stats toggle
 * (floating telemetry over the typing surface), and a control dock pinned to
 * the right of the mode tabs.
 */
import type { CSSProperties } from 'react';
import { ChartNoAxesColumnIcon, ChevronDownIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { completionPercent } from '@/lib/utils/completionPercent';
import { runProgressTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import {
  patchPrefs,
  useTypeAlongPrefs,
  useTypeAlongSession,
} from '@/store/typealong/typeAlongSession';
import { TypeAlongHeaderActions } from './TypeAlongHeaderActions';

const RING_R = 9;
const RING_C = 2 * Math.PI * RING_R;

function ProgressRing({ pct }: { pct: number }) {
  const offset = RING_C * (1 - Math.min(100, Math.max(0, pct)) / 100);
  return (
    <div className="tal-hud-rail__ring" aria-label={`Progress ${pct}%`}>
      <svg viewBox="0 0 26 26" className="tal-hud-rail__ring-svg" aria-hidden focusable="false">
        <circle className="tal-hud-rail__ring-track" cx="13" cy="13" r={RING_R} />
        <circle
          className="tal-hud-rail__ring-fill"
          cx="13"
          cy="13"
          r={RING_R}
          strokeDasharray={RING_C}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="tal-hud-rail__ring-value">{pct}</span>
    </div>
  );
}

export function TypeAlongHudRail({
  sessionId,
  className,
}: {
  sessionId: string;
  className?: string;
}) {
  const prefs = useTypeAlongPrefs();
  const session = useTypeAlongSession(sessionId);
  const expanded = prefs.hudRailExpanded;

  const pct = (() => {
    if (!session) return 0;
    const { done, total } = runProgressTotals(session);
    if (total === 0) return 100;
    return completionPercent(done, total);
  })();

  return (
    <aside
      className={cn(
        'tal-hud-rail',
        expanded ? 'tal-hud-rail--expanded' : 'tal-hud-rail--collapsed',
        className,
      )}
      style={{ '--tal-hud-pct': pct } as CSSProperties}
      aria-label="Type-along stats and controls"
    >
      <div className="tal-hud-rail__meter" aria-hidden />

      <div className="tal-hud-rail__pulse">
        <ProgressRing pct={pct} />
        <Tooltip label={expanded ? 'Hide live stats' : 'Show live stats'} side="right">
          <button
            tabIndex={0}
            type="button"
            className={cn('tal-hud-rail__toggle', expanded && 'tal-hud-rail__toggle--on')}
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide guided typing stats' : 'Show guided typing stats'}
            onClick={() => patchPrefs({ hudRailExpanded: !expanded })}
            onPointerDownCapture={(e) => e.stopPropagation()}
          >
            <ChartNoAxesColumnIcon className="h-3.5 w-3.5" aria-hidden />
            <span className="tal-hud-rail__toggle-label">Stats</span>
            <ChevronDownIcon
              className={cn(
                'tal-hud-rail__toggle-chevron h-3 w-3',
                expanded && 'tal-hud-rail__toggle-chevron--open',
              )}
              aria-hidden
            />
          </button>
        </Tooltip>
      </div>

      <div className="tal-hud-rail__dock">
        <TypeAlongHeaderActions
          sessionId={sessionId}
          layout="rail"
          className="tal-hud-rail__actions"
        />
      </div>
    </aside>
  );
}
