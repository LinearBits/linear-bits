import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { boardSharePolicyOf } from './boardSharePolicy';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { useBoardAppearance } from './ideaBoardAppearance';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import { defaultNoteSize, EDITABLE, type Viewport } from './ideaBoardSurfaceModel';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';

export function useIdeaBoardStageChrome({
  board,
  notesById,
  collab,
  stageRef,
  worldRef,
  boardRootRef,
  viewport,
  viewportRef,
  setViewport,
  presentingRef,
  laserMode,
  pendingSource,
  setPendingSource,
  setSelectedId,
  setMulti,
  setMultiSections,
  setSelectedLink,
  minimapOpen,
  setAppearance,
}: {
  board: IdeaBoardApi;
  notesById: ReadonlyMap<string, IdeaNote>;
  collab: ReturnType<typeof useCanvasCollab>;
  stageRef: RefObject<HTMLDivElement | null>;
  worldRef: RefObject<HTMLDivElement | null>;
  boardRootRef: RefObject<HTMLDivElement | null>;
  viewport: Viewport;
  viewportRef: MutableRefObject<Viewport>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  presentingRef: MutableRefObject<boolean>;
  laserMode: boolean;
  pendingSource: string | null;
  setPendingSource: Dispatch<SetStateAction<string | null>>;
  setSelectedId: Dispatch<SetStateAction<{ id: string; kind: 'note' | 'section' } | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  minimapOpen: boolean;
  setAppearance: ReturnType<typeof useBoardAppearance>[1];
}) {
  const [bottomInset, setBottomInset] = useState(0);
  useLayoutEffect(() => {
    const host = boardRootRef.current?.parentElement;
    if (!host) return;
    host.style.setProperty('--idea-bottom-inset', `${bottomInset}px`);
    return () => {
      host.style.removeProperty('--idea-bottom-inset');
    };
  }, [boardRootRef, bottomInset]);

  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef]);

  const [localLaserTrail, setLocalLaserTrail] = useState<
    { x: number; y: number; t: number }[] | null
  >(null);
  const laserTrailRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const laserFrameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(laserFrameRef.current), []);
  const lastLaserBroadcastRef = useRef<number>(0);

  useEffect(() => {
    if (!laserMode) {
      laserTrailRef.current = [];
      setLocalLaserTrail(null);
    }
  }, [laserMode]);
  useEffect(() => {
    if (!localLaserTrail || localLaserTrail.length === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      const remaining = laserTrailRef.current.filter((pt) => now - pt.t < 1200);
      laserTrailRef.current = remaining;
      setLocalLaserTrail(remaining.length > 0 ? [...remaining] : null);
    }, 250);
    return () => clearTimeout(timer);
  }, [localLaserTrail]);

  const [jumpedId, setJumpedId] = useState<string | null>(null);
  const jumpTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!pendingSource) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPendingSource(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pendingSource, setPendingSource]);

  // Drop stale selections if cards, sections, or links vanish remotely or via undo.
  useEffect(() => {
    const sectionIds = new Set(board.sections.map((section) => section.id));
    setSelectedId((current) =>
      !current || (current.kind === 'note' ? notesById.has(current.id) : sectionIds.has(current.id))
        ? current
        : null,
    );
    setMulti((current) => {
      const kept = current.filter((id) => notesById.has(id));
      return kept.length === current.length ? current : kept;
    });
    setMultiSections((current) => {
      const kept = current.filter((id) => sectionIds.has(id));
      return kept.length === current.length ? current : kept;
    });
    setSelectedLink((current) =>
      current && !board.links.some((link) => link.id === current) ? null : current,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state setters (stable)
  }, [notesById, board.sections, board.links]);

  const shownViewRef = useRef(viewport);
  const movingTimerRef = useRef(0);
  useLayoutEffect(() => {
    if (shownViewRef.current === viewport) return;
    shownViewRef.current = viewport;
    const world = worldRef.current;
    if (!world) return;
    world.setAttribute('data-moving', '');
    window.clearTimeout(movingTimerRef.current);
    movingTimerRef.current = window.setTimeout(() => world.removeAttribute('data-moving'), 160);
  }, [viewport, worldRef]);
  useEffect(() => () => window.clearTimeout(movingTimerRef.current), []);

  const pointerClientRef = useRef<Point | null>(null);
  const centerWorld = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    return {
      x: ((rect?.width ?? 900) / 2 - view.x) / view.zoom,
      y: ((rect?.height ?? 600) / 2 - view.y) / view.zoom,
    };
  };
  const toWorld = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    return {
      x: Math.round((clientX - (rect?.left ?? 0) - view.x) / view.zoom),
      y: Math.round((clientY - (rect?.top ?? 0) - view.y) / view.zoom),
    };
  };
  const pointerWorld = (): Point | null => {
    const client = pointerClientRef.current;
    return client ? toWorld(client.x, client.y) : null;
  };

  const centerOn = useCallback(
    (point: Point) =>
      setViewport((view) => ({
        ...view,
        x: (stageSizeRef.current.width || 900) / 2 - point.x * view.zoom,
        y: (stageSizeRef.current.height || 600) / 2 - point.y * view.zoom,
      })),
    [setViewport],
  );
  const minimapOpenRef = useRef(minimapOpen);
  minimapOpenRef.current = minimapOpen;
  const toggleMinimap = useCallback(
    () => setAppearance({ minimap: !minimapOpenRef.current }),
    [setAppearance],
  );

  const isStageTarget = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    return (
      el === stageRef.current ||
      !!el?.classList?.contains('idea-board__grid') ||
      !!el?.classList?.contains('idea-board__space') ||
      !!el?.classList?.contains('idea-board__world') ||
      !!el?.classList?.contains('idea-board__links')
    );
  };

  const handlePointerMoveWithPresence = (event: PointerEvent<HTMLDivElement>) => {
    const point = toWorld(event.clientX, event.clientY);
    pointerClientRef.current = { x: event.clientX, y: event.clientY };
    if (collab.isCollaborating && boardSharePolicyOf(collab.session).presence)
      collab.broadcastCursor(point.x, point.y);

    if (laserMode) {
      const now = Date.now();
      const newPoint = { x: Math.round(point.x), y: Math.round(point.y), t: now };
      const current = laserTrailRef.current.filter((pt) => now - pt.t < 1200);
      current.push(newPoint);
      laserTrailRef.current = current;
      if (!laserFrameRef.current)
        laserFrameRef.current = requestAnimationFrame(() => {
          laserFrameRef.current = 0;
          setLocalLaserTrail(laserTrailRef.current.length ? [...laserTrailRef.current] : null);
        });

      if (collab.isCollaborating && now - lastLaserBroadcastRef.current > 40) {
        lastLaserBroadcastRef.current = now;
        collab.broadcastLaser?.(current);
      }
    }
  };

  const makeStageHandlers = ({
    menuTargetAt,
    openStageRadial,
    setMenu,
    addNote,
  }: {
    menuTargetAt: (target: EventTarget | null, x: number, y: number) => IdeaMenuTarget | null;
    openStageRadial: (x: number, y: number) => void;
    setMenu: Dispatch<
      SetStateAction<{ position: { x: number; y: number }; target: IdeaMenuTarget } | null>
    >;
    addNote: ReturnType<typeof useIdeaBoardPlacement>['addNote'];
  }) => ({
    handleStageContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
      if (presentingRef.current) {
        event.preventDefault();
        return;
      }
      const target = menuTargetAt(event.target, event.clientX, event.clientY);
      if (!target) return;
      if ((event.target as HTMLElement).closest?.(EDITABLE)) return;
      event.preventDefault();
      if (target.kind === 'stage' && !event.shiftKey) {
        setMenu(null);
        openStageRadial(event.clientX, event.clientY);
        return;
      }
      if (target.kind === 'note') setSelectedId({ id: target.note.id, kind: 'note' });
      else if (target.kind === 'section') setSelectedId({ id: target.section.id, kind: 'section' });
      setMenu({ position: { x: event.clientX, y: event.clientY }, target });
    },
    handleStageDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => {
      if (presentingRef.current || !board.canEdit || !isStageTarget(event.target)) return;
      const point = toWorld(event.clientX, event.clientY);
      const size = defaultNoteSize('idea');
      addNote(
        undefined,
        { kind: 'idea', color: 'sun', title: 'Note' },
        { x: point.x - size.width / 2, y: point.y - size.height / 2 },
      );
    },
  });

  return {
    bottomInset,
    setBottomInset,
    stageSize,
    localLaserTrail,
    jumpedId,
    setJumpedId,
    jumpTimerRef,
    pointerClientRef,
    centerWorld,
    toWorld,
    pointerWorld,
    centerOn,
    toggleMinimap,
    isStageTarget,
    handlePointerMoveWithPresence,
    makeStageHandlers,
  };
}
