import { memo, useMemo, useRef, useState } from 'react';
import { MapIcon as MapIcon, XIcon } from 'lucide-react';
import { useCanvasPresenceOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import { boundsOf, type Point, type Rect } from './ideaBoardGeometry';
import type { IdeaColor } from './ideaBoardDocument';

const WIDTH = 176;
const HEIGHT = 116;
const HEX = Object.fromEntries(
  IDEA_COLOR_OPTIONS.map((option) => [option.id, option.hex]),
) as Record<IdeaColor, string>;

/** World → minimap projection: the world box shown and how it maps onto the SVG. */
interface Frame {
  box: Rect;
  scale: number;
  offsetX: number;
  offsetY: number;
}

function frameFor(items: readonly MinimapItem[], view: Rect): Frame {
  const content = boundsOf(items.map((item) => item.rect)) ?? view;
  const world = boundsOf([content, view])!;
  const pad = Math.max(world.width, world.height) * 0.06;
  const box = {
    x: world.x - pad,
    y: world.y - pad,
    width: world.width + pad * 2,
    height: world.height + pad * 2,
  };
  const scale = Math.min(WIDTH / box.width, HEIGHT / box.height);
  return {
    box,
    scale,
    offsetX: (WIDTH - box.width * scale) / 2,
    offsetY: (HEIGHT - box.height * scale) / 2,
  };
}

export interface MinimapPeerView {
  id: string;
  name: string;
  color: string;
  rect: Rect;
}

/**
 * Where each collaborator is looking, as world rects. A viewport without its
 * size (an older client) borrows this screen's view size.
 */
function peerViewRects(
  peers: readonly PeerPresence[],
  view: Rect,
  page: string | undefined,
): MinimapPeerView[] {
  const out: MinimapPeerView[] = [];
  for (const peer of peers) {
    const at = peer.viewport;
    // A teammate on another page looks at other cards: not on this map.
    if (!at || (page && (at.page ?? 'main') !== page)) continue;
    const width = at.w ?? view.width;
    const height = at.h ?? view.height;
    out.push({
      id: peer.id,
      name: peer.name || 'Teammate',
      color: peer.color,
      rect: { x: at.x - width / 2, y: at.y - height / 2, width, height },
    });
  }
  return out;
}

interface MinimapItem {
  id: string;
  rect: Rect;
  color: IdeaColor;
  selected?: boolean;
}

const NO_PEERS: readonly PeerPresence[] = [];

const sameRect = (a: Rect, b: Rect) =>
  a === b || (a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const containsRect = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const sameFrame = (a: Frame, b: Frame) =>
  a === b ||
  (sameRect(a.box, b.box) &&
    a.scale === b.scale &&
    a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY);

/** World → minimap rect for `frame`. */
function projectRect({ box, scale, offsetX, offsetY }: Frame, r: Rect): Rect {
  return {
    x: offsetX + (r.x - box.x) * scale,
    y: offsetY + (r.y - box.y) * scale,
    width: Math.max(2, r.width * scale),
    height: Math.max(2, r.height * scale),
  };
}

/**
 * The cards and frames drawn on the map. Memoised apart from the view box: a
 * pan inside the board's bounds keeps the projection, so it redraws nothing here.
 */
const MinimapItems = memo(function MinimapItems({
  notes,
  sections,
  frame,
}: {
  notes: readonly MinimapItem[];
  sections: readonly MinimapItem[];
  frame: Frame;
}) {
  return (
    <>
      {sections.map((section) => (
        <rect
          key={section.id}
          className="idea-minimap__section"
          {...projectRect(frame, section.rect)}
          rx={3}
          style={{ stroke: HEX[section.color] }}
        />
      ))}
      {notes.map((note) => (
        <rect
          key={note.id}
          className="idea-minimap__note"
          data-selected={note.selected || undefined}
          {...projectRect(frame, note.rect)}
          rx={1.5}
          style={{ fill: HEX[note.color] }}
        />
      ))}
    </>
  );
});

function sameItems(a: readonly MinimapItem[], b: readonly MinimapItem[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index]!;
    return (
      item.id === other.id &&
      item.color === other.color &&
      !item.selected === !other.selected &&
      sameRect(item.rect, other.rect)
    );
  });
}

function samePeerViews(a: readonly MinimapPeerView[], b: readonly MinimapPeerView[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((peer, index) => {
    const other = b[index]!;
    return (
      peer.id === other.id &&
      peer.name === other.name &&
      peer.color === other.color &&
      sameRect(peer.rect, other.rect)
    );
  });
}

interface IdeaBoardMinimapProps {
  notes: readonly MinimapItem[];
  sections: readonly MinimapItem[];
  /** The visible world rect. */
  view: Rect;
  /** The page shown; teammates looking at other pages are left off. */
  page?: string | undefined;
  open: boolean;
  onToggle: () => void;
  onCenter: (point: Point) => void;
}

/** The board rebuilds its item arrays each render; equal contents skip the map. */
function sameProps(prev: IdeaBoardMinimapProps, next: IdeaBoardMinimapProps): boolean {
  return (
    prev.open === next.open &&
    prev.page === next.page &&
    prev.onToggle === next.onToggle &&
    prev.onCenter === next.onCenter &&
    sameRect(prev.view, next.view) &&
    sameItems(prev.notes, next.notes) &&
    sameItems(prev.sections, next.sections)
  );
}

/**
 * Overview map (React Flow's MiniMap): cards in their colours, sections as
 * frames, and the visible viewport. Click or drag to move the view there.
 */
export const IdeaBoardMinimap = memo(function IdeaBoardMinimap(props: IdeaBoardMinimapProps) {
  // Teammates' views ride presence, read here so the board itself does not
  // re-render on every cursor frame. Presence also flushes on cursor moves, so
  // the map below re-renders only when a peer's viewport itself changed.
  const presence = useCanvasPresenceOptional();
  const peers = props.open && presence ? presence.peers : NO_PEERS;
  const latest = peerViewRects(peers, props.view, props.page);
  const peerViews = useRef(latest);
  if (!samePeerViews(peerViews.current, latest)) peerViews.current = latest;
  if (!props.open)
    return (
      <button
        tabIndex={0}
        type="button"
        className="idea-minimap__toggle nodrag"
        aria-label="Show minimap"
        title="Show minimap"
        onClick={props.onToggle}
      >
        <MapIcon size={14} />
      </button>
    );
  return <MinimapMap {...props} peerViews={peerViews.current} />;
}, sameProps);

/**
 * While dragging, the projection stays as it was at pointer-down (the view
 * moving would otherwise rescale the map and the box would run from the cursor).
 */
const MinimapMap = memo(function MinimapMap({
  notes,
  sections,
  view,
  peerViews,
  onToggle,
  onCenter,
}: Omit<IdeaBoardMinimapProps, 'open'> & { peerViews: readonly MinimapPeerView[] }) {
  // The frame captured at pointer-down: the ref for the handlers, the state to render with.
  const dragFrame = useRef<Frame | null>(null);
  const [frozen, setFrozen] = useState<Frame | null>(null);
  const dragSvgRect = useRef<{ left: number; top: number } | null>(null);
  const dragAnimFrame = useRef<number>(0);
  const dragPointer = useRef<{ x: number; y: number } | null>(null);
  const { x: viewX, y: viewY, width: viewW, height: viewH } = view;
  // The board's own bounds, once per content change (not per pan frame).
  const content = useMemo(
    () =>
      boundsOf([
        ...notes.map((item) => item.rect),
        ...sections.map((item) => item.rect),
        ...peerViews.map((peer) => peer.rect),
      ]),
    [notes, sections, peerViews],
  );
  const fittedRef = useRef<{ frame: Frame; content: Rect | null } | null>(null);
  const shown = { x: viewX, y: viewY, width: viewW, height: viewH };
  const ideal = frameFor(content ? [{ id: '', rect: content, color: 'sun' }] : [], shown);
  // The projection holds while the view box stays inside it (and it is not far
  // too big), so a pan redraws only the view box, not every card on the map.
  const kept = fittedRef.current;
  const fitted =
    kept &&
    kept.content === content &&
    (sameFrame(kept.frame, ideal) ||
      (containsRect(kept.frame.box, shown) &&
        kept.frame.box.width * kept.frame.box.height <= ideal.box.width * ideal.box.height * 2.25))
      ? kept.frame
      : ideal;
  fittedRef.current = { frame: fitted, content };
  const frame = frozen ?? fitted;
  const project = (r: Rect) => projectRect(frame, r);
  const toWorld = (
    clientX: number,
    clientY: number,
    at: Frame,
    rect: { left: number; top: number },
  ): Point => ({
    x: at.box.x + (clientX - rect.left - at.offsetX) / at.scale,
    y: at.box.y + (clientY - rect.top - at.offsetY) / at.scale,
  });
  const endDrag = () => {
    if (dragAnimFrame.current) {
      window.cancelAnimationFrame(dragAnimFrame.current);
      dragAnimFrame.current = 0;
    }
    dragSvgRect.current = null;
    dragPointer.current = null;
    if (!dragFrame.current) return;
    dragFrame.current = null;
    setFrozen(null);
  };
  const viewBox = project(view);
  return (
    <div className="idea-minimap nodrag" role="region" aria-label="Board minimap">
      <svg
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label="Board overview — click to move the view"
        onPointerDown={(event) => {
          event.stopPropagation();
          dragFrame.current = frame;
          const rect = event.currentTarget.getBoundingClientRect();
          const cachedRect = { left: rect.left, top: rect.top };
          dragSvgRect.current = cachedRect;
          setFrozen(frame);
          event.currentTarget.setPointerCapture?.(event.pointerId);
          onCenter(toWorld(event.clientX, event.clientY, frame, cachedRect));
        }}
        onPointerMove={(event) => {
          if (!dragFrame.current || !dragSvgRect.current) return;
          dragPointer.current = { x: event.clientX, y: event.clientY };
          if (!dragAnimFrame.current) {
            dragAnimFrame.current = window.requestAnimationFrame(() => {
              dragAnimFrame.current = 0;
              const point = dragPointer.current;
              const at = dragFrame.current;
              const rect = dragSvgRect.current;
              if (point && at && rect) onCenter(toWorld(point.x, point.y, at, rect));
            });
          }
        }}
        onPointerUp={(event) => {
          if (dragAnimFrame.current && dragFrame.current && dragSvgRect.current) {
            onCenter(toWorld(event.clientX, event.clientY, dragFrame.current, dragSvgRect.current));
          }
          endDrag();
        }}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <MinimapItems notes={notes} sections={sections} frame={frame} />
        {peerViews.map((peer) => (
          <rect
            key={`peer-${peer.id}`}
            className="idea-minimap__peer"
            {...project(peer.rect)}
            rx={2}
            style={{ stroke: peer.color }}
          >
            <title>{`${peer.name} is looking here`}</title>
          </rect>
        ))}
        <rect className="idea-minimap__view" {...viewBox} rx={2} />
      </svg>
      <button
        tabIndex={0}
        type="button"
        className="idea-minimap__close"
        aria-label="Hide minimap"
        title="Hide minimap"
        onClick={onToggle}
      >
        <XIcon size={11} />
      </button>
    </div>
  );
});
