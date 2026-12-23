import type { CSSProperties, ReactNode } from 'react';
import { EdgeToolbar } from '@xyflow/react';
import {
  ArrowLeftRightIcon,
  ChevronsRightIcon,
  CircleOffIcon,
  CornerDownRightIcon,
  MagnetIcon,
  MinusIcon,
  MoveRightIcon,
  RotateCcwIcon,
  RouteIcon,
  SlashIcon,
  SparklesIcon,
  SplineIcon,
  Trash2Icon,
  TypeIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  EDGE_ARROWS,
  EDGE_DASHES,
  EDGE_MOTIONS,
  EDGE_ROUTES,
  EDGE_SWATCHES,
  type EdgeAppearance,
  type EdgeAppearancePatch,
  type EdgeArrow,
  type EdgeDash,
  type EdgeMotion,
  type EdgeRoute,
} from '@/lib/canvas/edgeAppearance';

const ROUTE_META: Record<EdgeRoute, { label: string; icon: ReactNode }> = {
  bezier: { label: 'Curved', icon: <SplineIcon size={14} /> },
  smoothstep: { label: 'Rounded steps', icon: <RouteIcon size={14} /> },
  step: { label: 'Square steps', icon: <CornerDownRightIcon size={14} /> },
  straight: { label: 'Straight', icon: <SlashIcon size={14} /> },
  floating: { label: 'Floating (nearest side)', icon: <MagnetIcon size={14} /> },
};

const ARROW_META: Record<EdgeArrow, { label: string; icon: ReactNode }> = {
  none: { label: 'No arrowheads', icon: <MinusIcon size={14} /> },
  end: { label: 'Arrow at the end', icon: <MoveRightIcon size={14} /> },
  both: { label: 'Arrows at both ends', icon: <ArrowLeftRightIcon size={14} /> },
};

const MOTION_META: Record<EdgeMotion, { label: string; icon: ReactNode }> = {
  none: { label: 'Still', icon: <CircleOffIcon size={14} /> },
  dashes: { label: 'Marching dashes', icon: <ChevronsRightIcon size={14} /> },
  packets: { label: 'Data packets', icon: <SparklesIcon size={14} /> },
};

const DASH_LABEL: Record<EdgeDash, string> = {
  solid: 'Solid line',
  dashed: 'Dashed line',
  dotted: 'Dotted line',
};

function DashGlyph({ dash }: { dash: EdgeDash }) {
  const dasharray = dash === 'dashed' ? '4 3' : dash === 'dotted' ? '0.5 3' : undefined;
  return (
    <svg width={16} height={14} viewBox="0 0 16 14" aria-hidden>
      <line
        x1={2}
        y1={7}
        x2={14}
        y2={7}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        {...(dasharray ? { strokeDasharray: dasharray } : {})}
      />
    </svg>
  );
}

const SWATCH_NAMES: Record<string, string> = {
  'var(--edge)': 'Neutral',
  'var(--accent)': 'Accent',
  'var(--good)': 'Green',
  'var(--bad)': 'Red',
  'var(--team1-stroke)': 'Team one',
  'var(--team2-stroke)': 'Team two',
};

const ANCHOR_STYLE: CSSProperties = Object.freeze({ pointerEvents: 'none' });

function nextOf<T>(options: readonly T[], current: T): T {
  const i = options.indexOf(current);
  return options[(i + 1) % options.length]!;
}

function ToolButton({
  label,
  onClick,
  children,
  pressed,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
  danger?: boolean;
}) {
  return (
    <Tooltip label={label} side="top">
      <button
        type="button"
        className={cn('edge-toolbar__btn', danger && 'edge-toolbar__btn--danger')}
        aria-label={label}
        tabIndex={0}
        {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export interface CanvasEdgeToolbarProps {
  edgeId: string;
  x: number;
  y: number;
  appearance: EdgeAppearance;
  route: EdgeRoute;
  /** The stroke the wire is drawn with right now (override or board style). */
  stroke: string;
  /** Whether the wire shows an end arrow right now (for the arrow cycle's start). */
  hasEndArrow: boolean;
  hasStartArrow: boolean;
  animated: boolean;
  onPatch: (patch: EdgeAppearancePatch) => void;
  onEditLabel: () => void;
  onDelete: () => void;
  /** Escape: deselect the wire, which closes the toolbar. */
  onDismiss: () => void;
}

/**
 * React Flow's `EdgeToolbar` for the selected wire: route, line, arrowheads,
 * motion, colour, label and delete. It does not scale with zoom, so it stays
 * usable on a zoomed-out board. Every change lands in the edge's `data`, which
 * the canvas doc already shares with collaborators.
 */
export function CanvasEdgeToolbar({
  edgeId,
  x,
  y,
  appearance,
  route,
  stroke,
  hasEndArrow,
  hasStartArrow,
  animated,
  onPatch,
  onEditLabel,
  onDelete,
  onDismiss,
}: CanvasEdgeToolbarProps) {
  const arrow: EdgeArrow =
    appearance.arrow ?? (hasStartArrow && hasEndArrow ? 'both' : hasEndArrow ? 'end' : 'none');
  const dash: EdgeDash = appearance.dash ?? 'solid';
  const motion: EdgeMotion = appearance.motion ?? (animated ? 'dashes' : 'none');
  const customized =
    !!appearance.route ||
    !!appearance.stroke ||
    !!appearance.arrow ||
    !!appearance.dash ||
    !!appearance.motion;
  return (
    <EdgeToolbar
      edgeId={edgeId}
      x={x}
      y={y}
      alignY="bottom"
      className="edge-toolbar-anchor"
      // The gap under the bar must not swallow clicks meant for the board.
      style={ANCHOR_STYLE}
    >
      <div
        className="edge-toolbar nodrag nopan nowheel"
        role="toolbar"
        aria-label="Connection style"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onDismiss();
        }}
      >
        <ToolButton
          label={`Route: ${ROUTE_META[route].label}`}
          onClick={() => onPatch({ route: nextOf(EDGE_ROUTES, route) })}
        >
          {ROUTE_META[route].icon}
        </ToolButton>
        <ToolButton
          label={DASH_LABEL[dash]}
          onClick={() => onPatch({ dash: nextOf(EDGE_DASHES, dash) })}
        >
          <DashGlyph dash={dash} />
        </ToolButton>
        <ToolButton
          label={ARROW_META[arrow].label}
          onClick={() => onPatch({ arrow: nextOf(EDGE_ARROWS, arrow) })}
        >
          {ARROW_META[arrow].icon}
        </ToolButton>
        <ToolButton
          label={`Motion: ${MOTION_META[motion].label}`}
          onClick={() => onPatch({ motion: nextOf(EDGE_MOTIONS, motion) })}
        >
          {MOTION_META[motion].icon}
        </ToolButton>
        <span className="edge-toolbar__sep" aria-hidden />
        <div className="edge-toolbar__swatches" role="group" aria-label="Colour">
          {EDGE_SWATCHES.map((swatch) => {
            const name = SWATCH_NAMES[swatch] ?? swatch;
            const active = stroke === swatch;
            return (
              <button
                tabIndex={0}
                key={swatch}
                type="button"
                className={cn('edge-toolbar__swatch', active && 'edge-toolbar__swatch--active')}
                style={{ background: swatch }}
                aria-label={`Colour: ${name}`}
                aria-pressed={active}
                onClick={(e) => {
                  e.stopPropagation();
                  onPatch({ stroke: swatch === 'var(--edge)' ? undefined : swatch });
                }}
              />
            );
          })}
        </div>
        <span className="edge-toolbar__sep" aria-hidden />
        <ToolButton label="Edit label" onClick={onEditLabel}>
          <TypeIcon size={14} />
        </ToolButton>
        {customized && (
          <ToolButton
            label="Reset to board style"
            onClick={() =>
              onPatch({
                route: undefined,
                stroke: undefined,
                arrow: undefined,
                dash: undefined,
                motion: undefined,
              })
            }
          >
            <RotateCcwIcon size={14} />
          </ToolButton>
        )}
        <ToolButton label="Remove connection" onClick={onDelete} danger>
          <Trash2Icon size={14} />
        </ToolButton>
      </div>
    </EdgeToolbar>
  );
}
