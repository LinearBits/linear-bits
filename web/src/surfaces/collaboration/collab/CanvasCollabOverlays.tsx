import { memo, useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { useStoreApi } from '@xyflow/react';
import {
  BoardViewportPortal,
  useBoardStore,
  type BoardStoreState,
} from '@/surfaces/collaboration/board';
import { RadioIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab, useCanvasPresence, type PeerPresence } from './CanvasCollabProvider';
import { usePeerSelectionsOptional } from './canvasCollabContext';
import { edgeIdFromSelection } from './protocol/canvasDoc';
import type { CanvasPing, PeerSelection } from './state/collabTypes';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { CollabCommentsLayer, REVEAL_CANVAS_COMMENT_EVENT } from './CollabCommentPins';
import './collab-overlays.css';

export { REVEAL_CANVAS_COMMENT_EVENT };

/**
 * Smoothly follow a throttled remote point. Presence samples arrive ~22fps; a
 * per-frame lerp toward the latest sample makes cursors/ghosts glide instead of
 * teleport, so real-time feels faster than the wire rate. Writes the DOM
 * transform directly (no per-frame React re-render).
 *
 * Accepts primitive coordinates so callers never allocate a fresh object
 * literal per render and accidentally restart the easing loop.
 */
function useLerpFollow(
  tx: number | undefined,
  ty: number | undefined,
  ref: React.RefObject<HTMLElement | null>,
  {
    offsetX = 0,
    offsetY = 0,
    ease = 0.28,
  }: { offsetX?: number; offsetY?: number; ease?: number } = {},
) {
  const hasTarget =
    tx !== undefined && ty !== undefined && Number.isFinite(tx) && Number.isFinite(ty);
  const targetRef = useRef<{ x: number; y: number } | undefined>(
    hasTarget ? { x: tx, y: ty } : undefined,
  );
  targetRef.current = hasTarget ? { x: tx, y: ty } : undefined;
  const renderRef = useRef<{ x: number; y: number } | undefined>(targetRef.current);
  const rafRef = useRef(0);
  const kickRef = useRef<() => void>(() => {});
  useEffect(() => {
    const tick = () => {
      rafRef.current = 0;
      const t = targetRef.current;
      const el = ref.current;
      if (!t || !el) return;
      const c = renderRef.current ?? t;
      // Snap on first sample or big jumps (e.g. viewport change), else ease.
      const far = Math.abs(t.x - c.x) > 400 || Math.abs(t.y - c.y) > 400;
      const nx = far ? t.x : c.x + (t.x - c.x) * ease;
      const ny = far ? t.y : c.y + (t.y - c.y) * ease;
      renderRef.current = { x: nx, y: ny };
      el.style.transform = `translate(${nx + offsetX}px, ${ny + offsetY}px)`;
      // Park the loop once converged on the latest sample; the target-change
      // effect below restarts it. N idle peers must not cost N rAF loops.
      if (Math.abs(t.x - nx) < 0.1 && Math.abs(t.y - ny) < 0.1) {
        renderRef.current = t;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    kickRef.current = () => {
      if (rafRef.current === 0) rafRef.current = requestAnimationFrame(tick);
    };
    if (targetRef.current) kickRef.current();
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [ref, offsetX, offsetY, ease]);
  useEffect(() => {
    if (hasTarget) kickRef.current();
    // A point that went away (cursor left the board) restarts from its next sample.
    else renderRef.current = undefined;
  }, [hasTarget, tx, ty]);
  // Where the element is drawn right now. A render that wrote the raw target
  // into `style.transform` jumped the element ahead of the eased position and
  // the next frame pulled it back: every sample flickered.
  return renderRef.current ?? targetRef.current;
}

/** SVG cursor glyph + name tag + live cursor chat for one peer, eased toward its latest position. */
const PeerCursor = memo(function PeerCursor({ peer }: { peer: PeerPresence }) {
  const ref = useRef<HTMLDivElement>(null);
  const drawn = useLerpFollow(peer.cursor?.x, peer.cursor?.y, ref, { offsetX: -2, offsetY: -2 });
  if (!peer.cursor || !drawn) return null;
  return (
    <div
      ref={ref}
      className="peer-cursor pointer-events-none absolute left-0 top-0 select-none"
      style={{
        zIndex: 40,
        willChange: 'transform',
        transform: `translate(${drawn.x - 2}px, ${drawn.y - 2}px)`,
      }}
    >
      <div className="peer-cursor__inner">
        <svg width={18} height={18} viewBox="0 0 18 18" fill="none" style={{ display: 'block' }}>
          <path
            d="M2 2 L2 15 L6 11 L9 16 L11 15 L8 10 L14 10 Z"
            fill={peer.color}
            stroke="var(--bg)"
            strokeWidth={1}
            strokeLinejoin="round"
          />
        </svg>
        <span
          className={cn(
            'peer-cursor__label absolute left-3 top-3 whitespace-nowrap rounded px-1.5 py-0.5 font-medium text-white shadow-sm',
            chromeText.tight,
          )}
          style={{
            background: peer.color,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
          }}
        >
          {peer.name}
        </span>
        {peer.chat?.text ? (
          <div className="peer-cursor__chat" style={{ background: peer.color }}>
            {peer.chat.text}
          </div>
        ) : null}
      </div>
    </div>
  );
});

interface NodeSize {
  width: number | undefined;
  height: number | undefined;
}

interface NodeBox extends NodeSize {
  x: number;
  y: number;
}

const sameSize = (a: NodeSize | null, b: NodeSize | null) =>
  a === b || (!!a && !!b && a.width === b.width && a.height === b.height);

const sameBox = (a: NodeBox | null, b: NodeBox | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && sameSize(a, b));

/**
 * One node's size (measured first), read through a store subscription so an
 * overlay tracks it as the node resizes, while store updates that leave it
 * alone — other nodes, a pan, this node moving — do not re-render the overlay.
 */
function useNodeSize(nodeId: string): NodeSize | null {
  const select = useCallback(
    (s: BoardStoreState): NodeSize | null => {
      const node = s.nodeLookup.get(nodeId);
      if (!node) return null;
      return {
        width: node.measured?.width ?? node.width,
        height: node.measured?.height ?? node.height,
      };
    },
    [nodeId],
  );
  return useBoardStore(select, sameSize);
}

/** {@link useNodeSize} plus the node's absolute flow position, for overlays drawn on the node. */
function useNodeBox(nodeId: string): NodeBox | null {
  const select = useCallback(
    (s: BoardStoreState): NodeBox | null => {
      const node = s.nodeLookup.get(nodeId);
      if (!node) return null;
      const abs = node.internals?.positionAbsolute;
      const pos = abs ?? (node as { position?: { x: number; y: number } }).position;
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
      return {
        x: pos.x,
        y: pos.y,
        width: node.measured?.width ?? node.width,
        height: node.measured?.height ?? node.height,
      };
    },
    [nodeId],
  );
  return useBoardStore(select, sameBox);
}

/** Colored ring around one node the peer has selected. */
const SelectionHalo = memo(function SelectionHalo({
  nodeId,
  color,
}: {
  nodeId: string;
  color: string;
}) {
  const box = useNodeBox(nodeId);
  if (!box) return null;
  const { x, y } = box;
  const w = box.width ?? 0;
  const h = box.height ?? 0;
  if (!w || !h) return null;
  return (
    <div
      className="selection-halo pointer-events-none absolute rounded-[calc(var(--radius)+3px)]"
      style={{
        left: x - 3,
        top: y - 3,
        width: w + 6,
        height: h + 6,
        border: `2px solid ${color}`,
        boxShadow: `0 0 0 1px color-mix(in srgb, ${color} 30%, transparent)`,
        zIndex: 30,
      }}
    />
  );
});

/**
 * A node-sized ghost outline following a peer mid-drag, eased toward the latest
 * streamed position so the move reads as live motion rather than 22fps steps.
 */
const DragGhost = memo(function DragGhost({
  nodeId,
  x,
  y,
  color,
}: {
  nodeId: string;
  x: number;
  y: number;
  color: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLerpFollow(x, y, ref, { ease: 0.32 });
  const size = useNodeSize(nodeId);
  const w = size?.width ?? 160;
  const h = size?.height ?? 100;
  return (
    <div
      ref={ref}
      className="drag-ghost pointer-events-none absolute left-0 top-0 rounded-[var(--radius)]"
      style={{
        width: w,
        height: h,
        transform: `translate(${x}px, ${y}px)`,
        border: `2px dashed ${color}`,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
        zIndex: 25,
        willChange: 'transform',
      }}
    />
  );
});

/** A peer's wire that stopped updating this long ago is drawn no more (its end was lost). */
const PEER_WIRE_STALE_MS = 15_000;

/** The path of a peer's in-progress wire: a gentle arc, since its ports are unknown here. */
function peerWirePath(w: { fx: number; fy: number; tx: number; ty: number }): string {
  const mx = (w.fx + w.tx) / 2;
  const my = (w.fy + w.ty) / 2;
  const bend = 0.12;
  const cx = mx - (w.ty - w.fy) * bend;
  const cy = my + (w.tx - w.fx) * bend;
  return `M${w.fx},${w.fy} Q${cx},${cy} ${w.tx},${w.ty}`;
}

/**
 * A teammate dragging a new wire between panels: their dashed line in their
 * colour, ending at their pointer with their name — so two people never wire
 * the same pair at once, and a walkthrough shows what is being connected.
 */
const PeerWireGhost = memo(function PeerWireGhost({ peer }: { peer: PeerPresence }) {
  const wire = peer.connecting;
  // A lost "ended" frame must not leave the wire up until the peer next moves:
  // re-render once it goes stale.
  const [, expire] = useReducer((n: number) => n + 1, 0);
  const at = wire?.at;
  useEffect(() => {
    if (at === undefined) return;
    const left = at + PEER_WIRE_STALE_MS - Date.now();
    if (left < 0) return;
    const timer = setTimeout(expire, left + 50);
    return () => clearTimeout(timer);
  }, [at]);
  if (!wire || Date.now() - wire.at > PEER_WIRE_STALE_MS) return null;
  return (
    <div
      className={cn('peer-wire pointer-events-none absolute left-0 top-0', {
        'peer-wire--invalid': wire.valid === false,
        'peer-wire--valid': wire.valid === true,
      })}
      style={{ zIndex: 35, color: peer.color }}
      data-peer-wire={peer.id}
    >
      <svg className="peer-wire__svg" width={1} height={1} aria-hidden>
        <path d={peerWirePath(wire)} className="peer-wire__path" />
        <circle cx={wire.fx} cy={wire.fy} r={4} className="peer-wire__dot" />
        <circle cx={wire.tx} cy={wire.ty} r={5} className="peer-wire__end" />
      </svg>
      <span
        className={cn('peer-wire__tag absolute whitespace-nowrap text-white', chromeText.tight)}
        style={{ left: wire.tx + 9, top: wire.ty + 7, background: peer.color }}
      >
        {peer.name}
      </span>
    </div>
  );
});

const PeerWiresLayer = memo(function PeerWiresLayer({ peers }: { peers: readonly PeerPresence[] }) {
  return (
    <>
      {peers.map((peer) =>
        peer.connecting ? <PeerWireGhost key={`wire-${peer.id}`} peer={peer} /> : null,
      )}
    </>
  );
});

const PeerCursorsLayer = memo(function PeerCursorsLayer({
  peers,
}: {
  peers: readonly PeerPresence[];
}) {
  return (
    <>
      {peers.map((peer) => (
        <PeerCursor key={`cursor-${peer.id}`} peer={peer} />
      ))}
    </>
  );
});

const PeerSelectionsLayer = memo(function PeerSelectionsLayer({
  peers,
}: {
  peers: readonly PeerSelection[];
}) {
  return (
    <>
      {peers.flatMap((peer) =>
        peer.selection
          // Selected edges glow on the edge itself (RemovableEdge), not as a halo.
          .filter((id) => edgeIdFromSelection(id) === null)
          .map((nodeId) => (
            <SelectionHalo key={`sel-${peer.id}-${nodeId}`} nodeId={nodeId} color={peer.color} />
          )),
      )}
    </>
  );
});

const PeerDragsLayer = memo(function PeerDragsLayer({ peers }: { peers: readonly PeerPresence[] }) {
  return (
    <>
      {peers.flatMap((peer) =>
        Object.entries(peer.drags).map(([nodeId, pos]) => (
          <DragGhost
            key={`drag-${peer.id}-${nodeId}`}
            nodeId={nodeId}
            x={pos.x}
            y={pos.y}
            color={peer.color}
          />
        )),
      )}
    </>
  );
});

/** A live radar ping with expanding ripples and a luminous name tag. */
const RadarPing = memo(function RadarPing({ ping }: { ping: CanvasPing }) {
  return (
    <div
      className="collab-radar-ping pointer-events-none absolute select-none"
      style={{
        left: ping.x,
        top: ping.y,
        zIndex: 55,
      }}
      data-testid="radar-ping"
    >
      <div className="radar-ping-ring ring-1" style={{ borderColor: ping.color }} />
      <div className="radar-ping-ring ring-2" style={{ borderColor: ping.color }} />
      <div className="radar-ping-ring ring-3" style={{ borderColor: ping.color }} />
      <div
        className="radar-ping-dot"
        style={{
          backgroundColor: ping.color,
          boxShadow: `0 0 14px ${ping.color}`,
        }}
      />
      <div
        className="radar-ping-tag"
        style={{
          background: `color-mix(in srgb, ${ping.color} 80%, #0b0d13)`,
          borderColor: `color-mix(in srgb, ${ping.color} 50%, white)`,
        }}
      >
        <RadioIcon className="h-3 w-3 animate-pulse" />
        <span>{ping.name}</span>
        {ping.text ? <span className="opacity-90 font-normal">· {ping.text}</span> : null}
      </div>
    </div>
  );
});

const CollabPingsLayer = memo(function CollabPingsLayer({
  pings,
}: {
  pings: readonly CanvasPing[];
}) {
  return (
    <>
      {pings.map((ping) => (
        <RadarPing key={ping.id} ping={ping} />
      ))}
    </>
  );
});

/**
 * Ambient floating banner shown when following a collaborator's viewport.
 * Pressing Escape or clicking "Stop" releases follow mode.
 */
const ActiveFollowBanner = memo(function ActiveFollowBanner({
  peer,
  onStop,
}: {
  peer: PeerPresence | undefined;
  onStop: () => void;
}) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isEditableTarget(e.target)) onStop();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStop]);

  const name = peer?.name ?? 'Collaborator';
  const color = peer?.color ?? 'var(--accent)';

  return (
    <div
      className="active-follow-banner pointer-events-auto absolute top-3.5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-full border border-border/80 bg-panel px-3.5 py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.36)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-200"
      role="status"
      aria-live="polite"
      data-testid="active-follow-banner"
    >
      <div className="relative flex items-center justify-center">
        <span
          className="relative inline-flex h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: color }}
        >
          <span
            className="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full opacity-75"
            style={{ backgroundColor: color }}
          />
        </span>
      </div>
      <span className={cn('font-medium text-foreground', chromeText.sm)}>
        Following <strong className="font-semibold text-accent">{name}</strong>
      </span>
      <button
        tabIndex={0}
        type="button"
        onClick={onStop}
        aria-label="Stop following"
        className={cn(
          'ml-1 inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2 py-0.5 font-medium text-secondary-foreground transition-all hover:bg-destructive hover:text-destructive-foreground',
          chromeText.tight,
        )}
      >
        <XIcon className="h-3 w-3" />
        <span>Stop</span>
        <kbd className="opacity-60 text-[length:var(--fs-2xs)] ml-0.5">Esc</kbd>
      </button>
    </div>
  );
});

/**
 * Syncs the live React Flow zoom scale to `--rf-zoom` directly on the overlay
 * host DOM node via store subscription — zero React re-renders during pan/zoom.
 */
function CanvasZoomVarHost({ children }: { children: React.ReactNode }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const storeApi = useStoreApi();
  useLayoutEffect(() => {
    let lastZoom = -1;
    const sync = () => {
      const t = storeApi.getState().transform;
      const z = t && Number.isFinite(t[2]) && t[2] > 0 ? t[2] : 1;
      if (z === lastZoom) return;
      lastZoom = z;
      hostRef.current?.style.setProperty('--rf-zoom', String(z));
    };
    sync();
    return storeApi.subscribe(sync);
  }, [storeApi]);
  return (
    <div ref={hostRef} className="canvas-collab-overlays-host pointer-events-none absolute inset-0">
      {children}
    </div>
  );
}

const PeerReactionsLayer = memo(function PeerReactionsLayer({
  reactions,
}: {
  reactions: readonly {
    id: string;
    emoji: string;
    name: string;
    color: string;
    x: number;
    y: number;
  }[];
}) {
  return (
    <>
      {reactions.map((r) => (
        <div
          key={`react-${r.id}`}
          className="peer-reaction"
          style={{ left: r.x, top: r.y, zIndex: 60 }}
          aria-hidden
        >
          <div className="peer-reaction__inner">
            <span className="peer-reaction__emoji">{r.emoji}</span>
            <span className="peer-reaction__name" style={{ background: r.color }}>
              {r.name}
            </span>
          </div>
        </div>
      ))}
    </>
  );
});

/**
 * Real-time presence + comment overlays rendered inside <ReactFlow> via
 * <BoardViewportPortal> so they live in flow-space and track pan/zoom. Renders
 * nothing outside an active collab session.
 */
export function CanvasCollabOverlays({
  showFollowBanner = true,
}: {
  /** Set false when another stage control owns the active-follow status pill. */
  showFollowBanner?: boolean;
} = {}) {
  const { isCollaborating, session } = useCanvasCollab();
  const { peers, pings = [], reactions = [], followId, setFollowId } = useCanvasPresence();
  // Selections only change on a selection, name or color change; `peers` changes
  // on every cursor flush and re-rendered the whole halo layer with it.
  const peerSelections = usePeerSelectionsOptional() ?? peers;
  const showCursors = session?.interviewRuntime?.boardShare?.presence !== false;
  const stopFollowing = useCallback(() => setFollowId(null), [setFollowId]);
  if (!isCollaborating) return null;

  return (
    <>
      <BoardViewportPortal>
        <CanvasZoomVarHost>
          {showCursors ? <PeerCursorsLayer peers={peers} /> : null}
          <PeerSelectionsLayer peers={peerSelections} />
          <PeerDragsLayer peers={peers} />
          <PeerWiresLayer peers={peers} />
          <PeerReactionsLayer reactions={reactions} />
          <CollabPingsLayer pings={pings} />
          <CollabCommentsLayer />
        </CanvasZoomVarHost>
      </BoardViewportPortal>
      {showFollowBanner && followId && (
        <ActiveFollowBanner peer={peers.find((p) => p.id === followId)} onStop={stopFollowing} />
      )}
    </>
  );
}
