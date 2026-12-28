/**
 * The unified games map — every game in the arcade lives on one pannable,
 * pinch-zoomable xyflow canvas. The room shares it: peers' cursors and tap
 * pings render live, and the staged game is framed for everyone at once.
 *
 * Gestures: one-finger drag / trackpad scroll pans, pinch or ctrl+scroll
 * zooms, double-tap (or long-press) on empty space drops a ping everyone sees.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useNodesState,
  useReactFlow,
  type Node,
} from '@xyflow/react';
import { LocateIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useWorkspace } from '../../store/workspace';
import { useArcadeStrings } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { ALL_GAMES, getGame } from '../registry';
import { gameAccentColor } from '../gamePresentation';
import { canOpenGame } from './hubFilters';
import { buildHubLayout, HUB_CARD_H, HUB_CARD_W, HUB_LABEL_H } from './hubLayout';
import { hubPeerColor, makeCursorThrottle, useHubFrames, type HubWatcher } from './hubPresence';
import { HubGameNode, HubIslandNode, type HubGameData } from './HubNodes';
import { HubCursorLayer } from './HubCursorLayer';

const nodeTypes = { hubGame: HubGameNode, hubIsland: HubIslandNode };

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 1.75;
const PING_TTL_MS = 1200;
const LONG_PRESS_MS = 520;
const LONG_PRESS_SLOP_PX = 14;

interface PingFx {
  key: string;
  x: number;
  y: number;
  color: string;
}

interface GamesHubCanvasProps {
  /** Id of the staged game (frames the map on it), or null while browsing. */
  selectedGameId: string | null;
  /** Recently suggested game — its card pulses for a moment. */
  hotGameId: string | null;
  /** Host-aggregated suggestion votes per game id. */
  votesByGame?: Record<string, number>;
  /** Peers browsing each game in their deck — rendered as chips on the card. */
  watchersByGame?: Record<string, HubWatcher[]>;
  /** Sidebar "lens" — bump seq to pan/zoom to a game without staging it. */
  focusRequest?: { gameId: string; seq: number } | null;
  onActivate: (gameId: string) => void;
  className?: string | undefined;
}

export function GamesHubCanvas(props: GamesHubCanvasProps) {
  return (
    <ReactFlowProvider>
      <HubCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function HubCanvasInner({
  selectedGameId,
  hotGameId,
  votesByGame,
  watchersByGame,
  focusRequest,
  onActivate,
  className,
}: GamesHubCanvasProps) {
  const { theme } = useWorkspace();
  const t = useArcadeStrings();
  const { playerCount, self } = useGameRoom();
  const rf = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [pings, setPings] = useState<PingFx[]>([]);
  const pingSeq = useRef(0);

  const layout = useMemo(() => buildHubLayout(ALL_GAMES), []);

  const initialNodes = useMemo<Node[]>(() => {
    const islands: Node[] = layout.islands.map((n) => ({
      id: n.id,
      type: n.type,
      position: n.position,
      width: n.width,
      height: HUB_LABEL_H - 16,
      data: { category: n.category, width: n.width },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 0,
    }));
    const games: Node[] = layout.games.map((n) => ({
      id: n.id,
      type: n.type,
      position: n.position,
      width: HUB_CARD_W,
      height: HUB_CARD_H,
      data: {
        gameId: n.gameId,
        canOpen: false,
        selected: false,
        hot: false,
        dim: false,
        votes: 0,
        watchers: [],
        onActivate,
      } satisfies HubGameData,
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 1,
    }));
    return [...islands, ...games];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial snapshot only
  }, [layout]);

  // Managed node state (onNodesChange lets xyflow commit measurements —
  // without it fitView never sees node dimensions and silently mis-frames).
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);

  // Merge the dynamic flags into the existing nodes, preserving `measured`.
  useEffect(() => {
    setNodes((cur) =>
      cur.map((n) => {
        if (n.type !== 'hubGame') return n;
        const gameId = (n.data as HubGameData).gameId;
        const game = getGame(gameId);
        return {
          ...n,
          zIndex: selectedGameId === gameId ? 2 : 1,
          data: {
            ...(n.data as HubGameData),
            canOpen: game ? canOpenGame(game, playerCount) : false,
            selected: selectedGameId === gameId,
            hot: hotGameId === gameId,
            dim: selectedGameId !== null && selectedGameId !== gameId,
            votes: votesByGame?.[gameId] ?? 0,
            watchers: watchersByGame?.[gameId] ?? [],
            onActivate,
          } satisfies HubGameData,
        };
      }),
    );
  }, [playerCount, selectedGameId, hotGameId, votesByGame, watchersByGame, onActivate, setNodes]);

  // Deterministic framing via setViewport — the layout is static and fully
  // known, so we frame it ourselves (the same pattern as the board games'
  // locked GameBoard viewport) instead of depending on fitView measurement.
  const frameRect = useCallback(
    (
      target: { x: number; y: number; width: number; height: number },
      opts: { padding: number; duration: number; maxZoom?: number; liftY?: number },
    ) => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 1 || rect.height < 1) return;
      const raw = Math.min(
        rect.width / (target.width * (1 + opts.padding * 2)),
        rect.height / (target.height * (1 + opts.padding * 2)),
      );
      const zoom = Math.min(Math.max(raw, MIN_ZOOM), opts.maxZoom ?? MAX_ZOOM);
      // d3 transitions run on requestAnimationFrame, which is frozen in
      // hidden tabs — jump instantly there so the map is framed on return.
      const duration = typeof document !== 'undefined' && document.hidden ? 0 : opts.duration;
      void rf.setViewport(
        {
          x: (rect.width - target.width * zoom) / 2 - target.x * zoom,
          y:
            (rect.height - target.height * zoom) / 2 -
            target.y * zoom -
            rect.height * (opts.liftY ?? 0),
          zoom,
        },
        duration > 0 ? { duration } : undefined,
      );
    },
    [rf],
  );

  const frameMap = useCallback(
    (duration = 550) => frameRect(layout.bounds, { padding: 0.05, duration }),
    [frameRect, layout],
  );

  // Frame the staged card in the upper half — the stage dock owns the bottom.
  const frameGame = useCallback(
    (gameId: string, duration = 550) => {
      const spec = layout.games.find((g) => g.gameId === gameId);
      if (!spec) return frameMap(duration);
      frameRect(
        { x: spec.position.x, y: spec.position.y, width: HUB_CARD_W, height: HUB_CARD_H },
        { padding: 0.55, maxZoom: 1.05, duration, liftY: 0.16 },
      );
    },
    [layout, frameRect, frameMap],
  );

  // Frame the staged game, or the whole map while browsing. No rAF gating: rAF never
  // fires in hidden tabs, and ReactFlow is initialized by now (child effects run first).
  useEffect(() => {
    if (selectedGameId) frameGame(selectedGameId);
    else frameMap();
  }, [selectedGameId, frameGame, frameMap]);

  // Sidebar lens: pan/zoom to a card without staging it.
  useEffect(() => {
    if (focusRequest && !selectedGameId) frameGame(focusRequest.gameId, 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seq bump is the trigger
  }, [focusRequest?.seq]);

  // Keyboard shortcut (M) and other chrome ask for a recenter via this event.
  useEffect(() => {
    const onRecenter = () => (selectedGameId ? frameGame(selectedGameId, 450) : frameMap(450));
    window.addEventListener('games:recenter', onRecenter);
    return () => window.removeEventListener('games:recenter', onRecenter);
  }, [selectedGameId, frameGame, frameMap]);

  // Keep the map framed through mount (the container can be 0×0 on the very
  // first pass), rotations, and browser-chrome resizes.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let debounce: number | null = null;
    const observer = new ResizeObserver(() => {
      if (debounce != null) window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        if (selectedGameId) frameGame(selectedGameId, 250);
        else frameMap(250);
      }, 120);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (debounce != null) window.clearTimeout(debounce);
    };
  }, [selectedGameId, frameGame, frameMap]);

  const addPing = useCallback((x: number, y: number, peerId: string) => {
    const key = `${peerId}-${pingSeq.current++}`;
    setPings((cur) => [...cur, { key, x, y, color: hubPeerColor(peerId) }]);
    window.setTimeout(() => setPings((cur) => cur.filter((p) => p.key !== key)), PING_TTL_MS);
  }, []);

  const sendFrame = useHubFrames((frame, fromId) => {
    if (frame.__hub === 'ping' && fromId !== self?.id) addPing(frame.x, frame.y, fromId);
  });

  const cursorThrottle = useMemo(() => makeCursorThrottle(sendFrame), [sendFrame]);
  useEffect(() => () => cursorThrottle.cancel(), [cursorThrottle]);

  const ping = useCallback(
    (clientX: number, clientY: number) => {
      const p = rf.screenToFlowPosition({ x: clientX, y: clientY });
      addPing(p.x, p.y, self?.id ?? 'me');
      sendFrame({ __hub: 'ping', x: p.x, y: p.y });
    },
    [rf, addPing, sendFrame, self],
  );

  // Long-press on empty canvas = ping (the touch counterpart of double-click).
  const pressRef = useRef<{ x: number; y: number; timer: number } | null>(null);
  const clearPress = useCallback(() => {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  }, []);

  // Let panning roam a bit beyond the map, but keep the map reachable.
  // The margin must be generous: d3-zoom clamps the *visible* rect to this
  // extent, so a tight extent silently overrides fitView's zoom on phones.
  const translateExtent = useMemo<[[number, number], [number, number]]>(() => {
    const b = layout.bounds;
    const m = Math.max(b.width, b.height, 1200);
    return [
      [b.x - m, b.y - m],
      [b.x + b.width + m, b.y + b.height + m],
    ];
  }, [layout]);

  return (
    <div
      ref={wrapRef}
      className={cn('relative h-full min-h-0 w-full', className)}
      role="application"
      aria-label={t.hub.mapLabel}
      onPointerMove={(e) => {
        if (!e.isPrimary) return;
        const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        cursorThrottle.send(p.x, p.y);
        const press = pressRef.current;
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_SLOP_PX) {
          clearPress();
        }
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || (e.target as Element).closest('.react-flow__node')) return;
        const { clientX, clientY } = e;
        clearPress();
        pressRef.current = {
          x: clientX,
          y: clientY,
          timer: window.setTimeout(() => {
            pressRef.current = null;
            ping(clientX, clientY);
          }, LONG_PRESS_MS),
        };
      }}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onDoubleClick={(e) => {
        if ((e.target as Element).closest('.react-flow__node')) return;
        ping(e.clientX, e.clientY);
      }}
    >
      <ReactFlow
        nodes={nodes}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        colorMode={theme}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        translateExtent={translateExtent}
        panOnDrag
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        proOptions={{ hideAttribution: true }}
        className="h-full w-full !bg-transparent"
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1.6} />
        <MiniMap
          position="top-right"
          pannable
          zoomable
          className="!hidden lg:!block"
          nodeColor={(n) => {
            const game = getGame((n.data as { gameId?: string }).gameId);
            return game ? `${gameAccentColor(game)}66` : 'transparent';
          }}
          nodeStrokeWidth={0}
          bgColor="transparent"
        />
        <Panel position="bottom-right" className="!m-3">
          <button
            tabIndex={0}
            type="button"
            title={t.hub.recenter}
            aria-label={t.hub.recenter}
            aria-keyshortcuts="m"
            onClick={() => (selectedGameId ? frameGame(selectedGameId, 450) : frameMap(450))}
            className={cn(
              focusRing,
              'grid h-11 w-11 touch-manipulation place-items-center rounded-2xl border border-edge bg-panel/75 text-ink2 shadow-lg backdrop-blur transition hover:bg-panel hover:text-ink motion-reduce:transition-none',
            )}
          >
            <LocateIcon aria-hidden="true" className="h-5 w-5" />
          </button>
        </Panel>
        <HubCursorLayer />
        {pings.length > 0 ? (
          <ViewportPortal>
            {pings.map((p) => (
              <span
                key={p.key}
                className="hub-ping"
                style={
                  {
                    left: p.x,
                    top: p.y,
                    '--hub-ping-color': p.color,
                    zIndex: 1999,
                  } as CSSProperties
                }
                aria-hidden
              />
            ))}
          </ViewportPortal>
        ) : null}
      </ReactFlow>
    </div>
  );
}
