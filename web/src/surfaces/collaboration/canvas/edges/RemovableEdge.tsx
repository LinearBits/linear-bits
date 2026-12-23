import {
  memo,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  Position,
  useReactFlow,
  useStore,
  type EdgeProps,
  type InternalNode,
  type ReactFlowState,
} from '@xyflow/react';
import { XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import {
  cleanEdgeLabel,
  edgeAppearanceOf,
  edgeRouteOf,
  withEdgeAppearance,
  type EdgeAppearancePatch,
  type EdgeRoute,
} from '@/lib/canvas/edgeAppearance';
import { EDGE_LABEL_NONE } from '../layout/edgeStyles';
import { CanvasEdgeToolbar } from './CanvasEdgeToolbar';
import {
  EdgeEditableContext,
  useEdgeDefaults,
  useEdgeFocus,
  usePeerEdgeColor,
  useSoloSelectedEdge,
} from './edgeContext';
import { floatingEdgeParams, sameFloatRect, type FloatRect } from './floatingEdge';
import { isImeComposing } from '@/lib/utils/keyboard';
import './canvas-edges.css';

/** Corner radius for `smoothstep` wires — matches the node radius scale. */
const SMOOTH_STEP_RADIUS = 12;
/** Wire run-out from a port before the first bend. */
const STEP_OFFSET = 24;
/** Dots riding a `packets` wire, and one lap's duration. */
const PACKETS = 3;
const PACKET_LAP_S = 2.4;

type Ends = readonly [FloatRect, FloatRect];

function rectOf(n: InternalNode): FloatRect {
  return {
    x: n.internals.positionAbsolute.x,
    y: n.internals.positionAbsolute.y,
    width: n.measured?.width ?? n.width ?? 0,
    height: n.measured?.height ?? n.height ?? 0,
  };
}

const sameEnds = (a: Ends | null, b: Ends | null) =>
  a === b || (!!a && !!b && sameFloatRect(a[0], b[0]) && sameFloatRect(a[1], b[1]));
const noEnds = (): Ends | null => null;
const selectEdgesEditable = (s: ReactFlowState) => s.edgesReconnectable;

/**
 * Both panels' boxes, for the floating route only. Other wires subscribe to a
 * constant, so a node move never re-renders an edge for this.
 */
function useFloatingEnds(enabled: boolean, source: string, target: string): Ends | null {
  const select = useCallback(
    (s: ReactFlowState): Ends | null => {
      const a = s.nodeLookup.get(source);
      const b = s.nodeLookup.get(target);
      return a && b ? [rectOf(a), rectOf(b)] : null;
    },
    [source, target],
  );
  return useStore(enabled ? select : noEnds, sameEnds);
}

interface PathInput {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
}

function edgePathFor(route: EdgeRoute, p: PathInput): [string, number, number] {
  switch (route) {
    case 'straight': {
      const [path, x, y] = getStraightPath(p);
      return [path, x, y];
    }
    case 'step': {
      const [path, x, y] = getSmoothStepPath({ ...p, borderRadius: 0, offset: STEP_OFFSET });
      return [path, x, y];
    }
    case 'smoothstep': {
      const [path, x, y] = getSmoothStepPath({
        ...p,
        borderRadius: SMOOTH_STEP_RADIUS,
        offset: STEP_OFFSET,
      });
      return [path, x, y];
    }
    default: {
      const [path, x, y] = getBezierPath(p);
      return [path, x, y];
    }
  }
}

/** Dots travelling source → target along the wire (React Flow's animated-SVG-edge pattern). */
const EdgePackets = memo(function EdgePackets({ path }: { path: string }) {
  return (
    <g className="removable-edge__packets" aria-hidden>
      {Array.from({ length: PACKETS }, (_, i) => (
        <circle key={i} r={3.25} className="removable-edge__packet">
          <animateMotion
            dur={`${PACKET_LAP_S}s`}
            begin={`${(-i * PACKET_LAP_S) / PACKETS}s`}
            repeatCount="indefinite"
            path={path}
          />
        </circle>
      ))}
    </g>
  );
});

function EdgeLabelInput({
  initial,
  onDone,
}: {
  initial: string;
  /** `byKey`: Enter or Escape closed it, so focus goes back to the wire. */
  onDone: (value: string | null, byKey: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  // Enter/Escape unmount the input, and some browsers then fire blur too: a
  // cancelled edit must not be saved by that blur, nor a commit sent twice.
  const done = useRef(false);
  const finish = (result: string | null, byKey: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(result, byKey);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (isImeComposing(e)) return;
    if (e.key === 'Enter') finish(value, true);
    else if (e.key === 'Escape') finish(null, true);
  };
  return (
    <input
      // Focus on open is the point of the double-click / Label button.
      autoFocus
      className="edge-label-input nodrag nopan"
      aria-label="Connection label"
      placeholder="Label…"
      value={value}
      maxLength={60}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => finish(value, false)}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}

/**
 * The stage's wire. Honours the board's path type plus the edge toolbar's own
 * overrides (route incl. floating, colour, dash, arrowheads, motion), shows its
 * label in a midpoint pill (double-click to edit), lifts with the panel under
 * the pointer, and glows in a teammate's colour while they have it selected.
 */
export function RemovableEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  markerStart,
  style,
  data,
  selected,
  animated,
}: EdgeProps) {
  const { deleteElements, updateEdge } = useReactFlow();
  const defaults = useEdgeDefaults();
  // Lock and seat rights (React Flow's `edgesReconnectable`), and not presenting.
  const reconnectable = useStore(selectEdgesEditable);
  const stageAllowsEdits = useContext(EdgeEditableContext);
  const editable = reconnectable && stageAllowsEdits;
  const focus = useEdgeFocus(id);
  const peerColor = usePeerEdgeColor(id);
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const [editingLabel, setEditingLabel] = useState(false);

  const appearance = edgeAppearanceOf({ data });
  const route = edgeRouteOf({ data });
  const ends = useFloatingEnds(route === 'floating', source, target);
  const float = ends ? floatingEdgeParams(ends[0], ends[1]) : null;
  const [edgePath, labelX, labelY] = edgePathFor(
    route,
    float
      ? {
          sourceX: float.sx,
          sourceY: float.sy,
          targetX: float.tx,
          targetY: float.ty,
          sourcePosition: float.sourceSide as Position,
          targetPosition: float.targetSide as Position,
        }
      : { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition },
  );

  // Shown as stored (React escapes it); only what the user types is cleaned.
  const rawLabel = typeof data?.label === 'string' ? data.label : '';
  const edgeLabel = rawLabel === EDGE_LABEL_NONE ? '' : rawLabel;
  const stroke =
    appearance.stroke ?? (typeof style?.stroke === 'string' ? style.stroke : 'var(--edge)');

  // Through React Flow's delete path, not a raw filter: that skipped the stage's
  // onBeforeDelete permission check (read-only viewers removed edges) and
  // onEdgesDelete, so auto-restore brought the edge back.
  const remove = useCallback(() => {
    void deleteElements({ edges: [{ id }] });
  }, [deleteElements, id]);
  const onRemoveClick = (e: MouseEvent) => {
    e.stopPropagation();
    remove();
  };

  // A controlled flow turns this into an `onEdgesChange` replace, so the stage's
  // history and the shared canvas doc see it like any other edge edit.
  // `replace`: React Flow otherwise merges the result over the old edge, which
  // kept a marker the change had removed (arrows off, reset).
  const patch = useCallback(
    (change: EdgeAppearancePatch) => {
      if (!editable) return;
      updateEdge(id, (edge) => withEdgeAppearance(edge, change, defaults), { replace: true });
    },
    [editable, updateEdge, id, defaults],
  );

  // The label input and the toolbar unmount under a key press; focus goes back
  // to the wire (React Flow's focusable edge) instead of dropping to <body>.
  const groupRef = useRef<SVGGElement>(null);
  const focusWire = useCallback(() => {
    groupRef.current?.closest<SVGElement>('.react-flow__edge')?.focus({ preventScroll: true });
  }, []);

  const finishLabel = useCallback(
    (value: string | null, byKey: boolean) => {
      setEditingLabel(false);
      if (byKey) focusWire();
      if (value === null) return;
      const next = cleanEdgeLabel(value)?.trim() ?? '';
      if (next === edgeLabel) return;
      patch({ label: next || EDGE_LABEL_NONE });
    },
    [edgeLabel, patch, focusWire],
  );
  const startLabel = useCallback(() => {
    if (editable) setEditingLabel(true);
  }, [editable]);
  const dismiss = useCallback(() => {
    focusWire();
    updateEdge(id, { selected: false });
  }, [focusWire, updateEdge, id]);

  const solo = useSoloSelectedEdge(id, !!selected);
  const active = hovered || !!selected;
  const toolbarOpen = solo && editable && !editingLabel;
  const packets = appearance.motion === 'packets' && !reducedMotion;
  // A toolbar colour stays visible through the hover and selected highlights.
  const pathStyle = useMemo<CSSProperties | undefined>(
    () =>
      appearance.stroke
        ? ({ ...style, '--edge-own-stroke': appearance.stroke } as CSSProperties)
        : style,
    [style, appearance.stroke],
  );

  return (
    <>
      <g
        ref={groupRef}
        className={cn('removable-edge', focus === 'dimmed' && 'removable-edge--dimmed')}
      >
        {peerColor && (
          <path
            d={edgePath}
            className="removable-edge__peer"
            style={{ stroke: peerColor }}
            data-peer-selected=""
          />
        )}
        <BaseEdge
          id={id}
          path={edgePath}
          interactionWidth={0}
          className={cn(
            'removable-edge__path',
            active && 'removable-edge__path--active',
            focus === 'related' && 'removable-edge__path--related',
            appearance.stroke && 'removable-edge__path--custom',
          )}
          {...(markerEnd ? { markerEnd } : {})}
          {...(markerStart ? { markerStart } : {})}
          {...(pathStyle ? { style: pathStyle } : {})}
        />
        {packets && (
          <g style={{ color: stroke }}>
            <EdgePackets path={edgePath} />
          </g>
        )}
      </g>
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={22}
        className="react-flow__edge-interaction"
        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          startLabel();
        }}
      />
      {(edgeLabel || (active && !toolbarOpen) || editingLabel) && (
        <EdgeLabelRenderer>
          <div
            className={cn(
              'edge-pill nodrag nopan',
              active && 'edge-pill--active',
              editingLabel && 'edge-pill--editing',
              focus === 'dimmed' && 'edge-pill--dimmed',
            )}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              startLabel();
            }}
          >
            {editingLabel ? (
              <EdgeLabelInput initial={edgeLabel} onDone={finishLabel} />
            ) : (
              edgeLabel && <span className="edge-pill__label">{edgeLabel}</span>
            )}
            {active && !toolbarOpen && !editingLabel && (
              <Tooltip label="Remove connection">
                <button
                  tabIndex={0}
                  type="button"
                  className="edge-delete"
                  onClick={onRemoveClick}
                  aria-label="Remove connection"
                >
                  <XIcon size={11} strokeWidth={2.25} />
                </button>
              </Tooltip>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
      {toolbarOpen && (
        <CanvasEdgeToolbar
          edgeId={id}
          x={labelX}
          y={labelY}
          appearance={appearance}
          route={route}
          stroke={stroke}
          hasEndArrow={!!markerEnd}
          hasStartArrow={!!markerStart}
          animated={!!animated}
          onPatch={patch}
          onEditLabel={startLabel}
          onDelete={remove}
          onDismiss={dismiss}
        />
      )}
    </>
  );
}
