import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquareIcon } from 'lucide-react';
import type * as Y from 'yjs';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { boardSharePolicyOf } from './boardSharePolicy';
import { openThreadCounts, REVEAL_CARD_COMMENTS_EVENT } from './ideaBoardComments';
import type { Rect } from './ideaBoardGeometry';
import { useCardComments } from './ideaBoardCollabStore';

// World layer: peers' cursors (with chat), reactions, activity marks, pins

interface CardMark {
  peer: PeerPresence;
  typing: boolean;
}

function marksByCard(peers: readonly PeerPresence[]): Map<string, CardMark[]> {
  const marks = new Map<string, CardMark[]>();
  const add = (id: string, mark: CardMark) => {
    const list = marks.get(id) ?? [];
    if (!list.some((item) => item.peer.id === mark.peer.id)) list.push(mark);
    marks.set(id, list);
  };
  for (const peer of peers) {
    if (peer.editing) add(peer.editing.id, { peer, typing: true });
  }
  for (const peer of peers) {
    for (const id of peer.selection) add(id, { peer, typing: false });
  }
  return marks;
}

function useLerpCursor(
  target: { x: number; y: number } | undefined,
  ref: React.RefObject<HTMLDivElement | null>,
  ease = 0.28,
) {
  const targetRef = useRef(target);
  targetRef.current = target;
  const renderRef = useRef(target);
  const rafRef = useRef(0);

  useEffect(() => {
    const tick = () => {
      rafRef.current = 0;
      const t = targetRef.current;
      const el = ref.current;
      if (!t || !el) return;
      const c = renderRef.current ?? t;
      const far = Math.abs(t.x - c.x) > 500 || Math.abs(t.y - c.y) > 500;
      const nx = far ? t.x : c.x + (t.x - c.x) * ease;
      const ny = far ? t.y : c.y + (t.y - c.y) * ease;
      renderRef.current = { x: nx, y: ny };
      el.style.transform = `translate(${nx}px, ${ny}px)`;
      if (Math.abs(t.x - nx) < 0.1 && Math.abs(t.y - ny) < 0.1) {
        renderRef.current = t;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    if (targetRef.current && rafRef.current === 0) {
      rafRef.current = requestAnimationFrame(tick);
    }
    // A cursor that went away (left the board) starts again from its next sample.
    if (!targetRef.current) renderRef.current = undefined;
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [target, ease, ref]);
  // Where the pointer is drawn now: a render writing the raw sample into
  // `style.transform` jumped it ahead and the next frame pulled it back.
  return renderRef.current ?? target;
}

const PeerPointer = memo(function PeerPointer({
  peer,
  showCursors,
}: {
  peer: PeerPresence;
  showCursors: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const target = showCursors ? peer.cursor : undefined;
  const drawn = useLerpCursor(target, ref);
  if (!showCursors || !peer.cursor || !drawn) return null;
  return (
    <div
      ref={ref}
      key={peer.id}
      className="idea-board__peer-pointer"
      style={{
        transform: `translate(${drawn.x}px, ${drawn.y}px)`,
        willChange: 'transform',
        ['--peer-color' as string]: peer.color,
      }}
      aria-hidden
    >
      <div className="idea-board__peer-pointer-body">
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M1 1l5.5 13 2-5.5L14 6.5z" />
        </svg>
        <span>{peer.name || 'Teammate'}</span>
      </div>
      {peer.chat ? <div className="idea-collab__chat-bubble">{peer.chat.text}</div> : null}
    </div>
  );
});

const LASER_FADE_MS = 1200;
const LASER_TICK_MS = 50;

const LaserTrailLayer = memo(function LaserTrailLayer({
  peers,
  localTrail,
}: {
  peers: readonly PeerPresence[];
  localTrail?: readonly { x: number; y: number; t: number }[] | null | undefined;
}) {
  const [, setTick] = useState(0);
  const now = Date.now();
  const peerTrails = peers.flatMap((p) => {
    const points = p.laser?.points;
    if (!points?.length) return [];
    // Points carry the sender's clock; `at` is when this browser received them,
    // so the newest point is taken as "then" here and the rest shift with it.
    const offset = p.laser!.at - points[points.length - 1]!.t;
    const valid = points.filter((pt) => now - (pt.t + offset) < LASER_FADE_MS);
    return valid.length > 1 ? [{ id: p.id, color: p.color, points: valid }] : [];
  });
  const localValid = localTrail ? localTrail.filter((pt) => now - pt.t < LASER_FADE_MS) : [];
  const visible = peerTrails.length > 0 || localValid.length > 1;
  // Expire trails on a calm 20fps interval instead of forcing React to
  // reconcile at 60–120fps on every rAF tick; stops immediately when empty.
  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), LASER_TICK_MS);
    return () => window.clearInterval(timer);
  }, [visible]);
  if (!visible) return null;

  return (
    <svg className="idea-collab__laser-svg" aria-hidden>
      {peerTrails.map((trail) => {
        const d = trail.points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
        const head = trail.points[trail.points.length - 1]!;
        return (
          <g key={trail.id} style={{ ['--peer-color' as string]: trail.color }}>
            <path d={d} className="idea-collab__laser-beam" stroke={trail.color} />
            <circle
              cx={head.x}
              cy={head.y}
              r={4}
              className="idea-collab__laser-dot"
              fill={trail.color}
            />
          </g>
        );
      })}
      {localValid.length > 1 ? (
        <g className="idea-collab__laser-local">
          <path
            d={localValid.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ')}
            className="idea-collab__laser-beam idea-collab__laser-beam--local"
          />
          <circle
            cx={localValid[localValid.length - 1]!.x}
            cy={localValid[localValid.length - 1]!.y}
            r={5}
            className="idea-collab__laser-dot idea-collab__laser-dot--local"
          />
        </g>
      ) : null}
    </svg>
  );
});

/**
 * Drawn inside the board's scaled world layer, so everything here is in board
 * coordinates. Pins are drawn solo too (comments outlive the room).
 */
export const IdeaBoardPeerLayer = memo(function IdeaBoardPeerLayer({
  rects,
  doc,
  localDoc = null,
  live,
  localLaserTrail,
  page,
}: {
  rects: ReadonlyMap<string, Rect>;
  doc: Y.Doc | null;
  /** This browser's local layer: threads on private cards live there. */
  localDoc?: Y.Doc | null;
  live: boolean;
  localLaserTrail?: readonly { x: number; y: number; t: number }[] | null | undefined;
  /** The page on screen: only teammates on it draw here (no page = the first). */
  page?: string | undefined;
}) {
  const presence = useCanvasPresenceOptional();
  // The host turned presence off (share settings): nobody's cursor is drawn.
  const showCursors = boardSharePolicyOf(useCanvasCollabOptional()?.session).presence;
  const allPeers = presence?.peers;
  const allReactions = presence?.reactions;
  const peers = useMemo(
    () =>
      live
        ? (allPeers ?? []).filter((peer) => !page || (peer.viewport?.page ?? 'main') === page)
        : [],
    [live, allPeers, page],
  );
  const reactions = live ? (allReactions ?? []) : [];
  const threads = useCardComments(doc, localDoc);
  const counts = useMemo(() => openThreadCounts(threads), [threads]);
  const marks = useMemo(() => marksByCard(peers), [peers]);

  return (
    <>
      <LaserTrailLayer peers={peers} localTrail={localLaserTrail} />
      {[...marks].map(([id, list]) => {
        const rect = rects.get(id);
        const lead = list[0];
        if (!rect || !lead) return null;
        const typing = list.some((mark) => mark.typing);
        return (
          <div
            key={`mark-${id}`}
            className="idea-collab__mark"
            data-typing={typing || undefined}
            aria-hidden
            style={{
              transform: `translate(${rect.x}px, ${rect.y}px)`,
              width: rect.width,
              height: rect.height,
              ['--peer-color' as string]: lead.peer.color,
            }}
          >
            <div className="idea-collab__mark-tags">
              {list.map((mark) => (
                <span
                  key={mark.peer.id}
                  style={{ ['--peer-color' as string]: mark.peer.color }}
                  data-typing={mark.typing || undefined}
                >
                  {mark.peer.name || 'Teammate'}
                  {mark.typing ? ' is typing…' : ''}
                </span>
              ))}
            </div>
          </div>
        );
      })}
      {[...counts].map(([id, count]) => {
        const rect = rects.get(id);
        if (!rect) return null;
        return (
          <button
            tabIndex={0}
            key={`pin-${id}`}
            type="button"
            className="idea-collab__pin nodrag"
            // `translate`, not `transform`: the pin's counter-zoom `scale` would
            // otherwise scale the offset too and fling the pin off its card.
            style={{ translate: `${rect.x + rect.width}px ${rect.y}px` }}
            aria-label={`${count} open ${count === 1 ? 'comment' : 'comments'} on this card`}
            title="Open comments"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              window.dispatchEvent(
                new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: { noteId: id } }),
              );
            }}
          >
            <MessageSquareIcon size={12} aria-hidden />
            <span>{count}</span>
          </button>
        );
      })}
      {peers.map((peer) => (
        <PeerPointer key={peer.id} peer={peer} showCursors={showCursors} />
      ))}
      {reactions.map((reaction) => (
        <div
          key={reaction.id}
          className="idea-collab__reaction"
          aria-hidden
          style={{
            transform: `translate(${reaction.x}px, ${reaction.y}px)`,
            ['--peer-color' as string]: reaction.color,
          }}
        >
          <span className="idea-collab__reaction-emoji">{reaction.emoji}</span>
          <span className="idea-collab__reaction-name">{reaction.name}</span>
        </div>
      ))}
    </>
  );
});
