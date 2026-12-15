/**
 * Live peer cursors on the hub canvas. Positions arrive in flow coordinates
 * over the room relay and render inside a ViewportPortal so they pan/zoom
 * with the map. State lives here (not in the canvas) so 15–30 updates/sec
 * never re-render the ReactFlow tree — only this small layer.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ViewportPortal } from '@xyflow/react';
import { useGameRoom } from '../net/useGameRoom';
import { CURSOR_STALE_MS, hubPeerColor, useHubFrames } from './hubPresence';

interface PeerCursor {
  x: number;
  y: number;
  at: number;
}

export function HubCursorLayer() {
  const { players, spectators, self } = useGameRoom();
  const [cursors, setCursors] = useState<ReadonlyMap<string, PeerCursor>>(new Map());
  const mapRef = useRef(new Map<string, PeerCursor>());
  const flushTimer = useRef<number | null>(null);

  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of [...players, ...spectators]) m.set(p.id, p.name || 'Player');
    return m;
  }, [players, spectators]);

  // Batch to ~30fps with a plain timeout — rAF stalls in hidden tabs, and a
  // returning user would face a frozen ghost swarm until the next frame.
  const commit = () => {
    if (flushTimer.current !== null) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      setCursors(new Map(mapRef.current));
    }, 33);
  };

  useHubFrames((frame, fromId) => {
    if (frame.__hub !== 'cursor' || fromId === self?.id) return;
    mapRef.current.set(fromId, { x: frame.x, y: frame.y, at: performance.now() });
    commit();
  });

  // Drop cursors of peers who stopped moving or left the room.
  useEffect(() => {
    const timer = setInterval(() => {
      const cutoff = performance.now() - CURSOR_STALE_MS;
      let changed = false;
      for (const [id, c] of mapRef.current) {
        if (c.at < cutoff || !names.has(id)) {
          mapRef.current.delete(id);
          changed = true;
        }
      }
      if (changed) commit();
    }, 1200);
    return () => {
      clearInterval(timer);
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
    };
  }, [names]);

  if (cursors.size === 0) return null;

  return (
    <ViewportPortal>
      {[...cursors].map(([id, c]) => {
        const color = hubPeerColor(id);
        return (
          <div
            key={id}
            className="hub-cursor"
            style={{ transform: `translate(${c.x}px, ${c.y}px)`, zIndex: 2000 }}
            aria-hidden
          >
            <svg width="20" height="20" viewBox="0 0 24 24" style={{ display: 'block' }}>
              <path
                d="M3 2l7.5 18 2.2-7.3L20 10.5z"
                fill={color}
                stroke="white"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="ms-3 mt-0.5 inline-block max-w-[9rem] truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-black text-white shadow-md"
              style={{ background: color }}
            >
              {names.get(id) ?? '·'}
            </span>
          </div>
        );
      })}
    </ViewportPortal>
  );
}
