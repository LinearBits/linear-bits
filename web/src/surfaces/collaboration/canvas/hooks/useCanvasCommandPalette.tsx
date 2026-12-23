import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  FileCode2Icon,
  GraduationCapIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  MaximizeIcon,
} from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import type { Item } from '@/content';
import { useSendToBoard, buildNativeQuestionCard } from '@/surfaces/career/interview';
import { migrateLegacyWhiteboardPayload } from '@/surfaces/career/interview/board/ideaSketchStrokes';
import { recordEvent } from '@/surfaces/career/interview/console';
import {
  emptyWhiteboardPayload,
  type WhiteboardPayload,
} from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import type { CommandSection } from '../ui';
import type { MenuItem } from '../ui';
import type { PanelFlowNode } from '../nodes';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab';

export interface CanvasContextMenuState {
  x: number;
  y: number;
  items: MenuItem[];
}

export interface CmdMenuState {
  anchor: { x: number; y: number; w: number; h: number };
  align: 'left' | 'right' | 'center';
  flow: { x: number; y: number };
}

export interface UseCanvasCommandPaletteOptions {
  present: boolean;
  lock: boolean;
  consoleMode: boolean;
  /** False for a seat that may not edit the board: the layout actions are withheld. */
  canModify?: boolean;
  isInterviewCanvas: boolean;
  wrapperRef: RefObject<HTMLElement | null>;
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  fitCanvas: (duration?: number) => void;
  reset: () => void;
  onFillCanvas: () => void;
  enterProblemInMode: (id: string, mode: 'visualize') => void;
  /** Drop a catalog problem onto the collaborative board instead of leaving it. */
  onProblemDrop?: (itemId: string, position: { x: number; y: number }) => void;
  collab: CanvasCollabApi;
}

export function useCanvasCommandPalette({
  present,
  lock,
  consoleMode,
  canModify = true,
  isInterviewCanvas,
  wrapperRef,
  nodesRef,
  screenToFlowPosition,
  fitCanvas,
  reset,
  onFillCanvas,
  enterProblemInMode,
  onProblemDrop,
  collab,
}: UseCanvasCommandPaletteOptions) {
  const runtime = useAppRuntime();
  const [menu, setMenu] = useState<CanvasContextMenuState | null>(null);
  // On-canvas command palette (double-click empty pane / Cmd-K).
  const [cmdMenu, setCmdMenu] = useState<CmdMenuState | null>(null);

  const openCommandMenu = useCallback(
    (
      target: { x: number; y: number; w?: number; h?: number },
      align: 'left' | 'right' | 'center' = 'left',
    ) => {
      if (present || lock) return;
      const r = wrapperRef.current?.getBoundingClientRect();
      const w = target.w ?? 0;
      const h = target.h ?? 0;
      const client = { x: target.x + w / 2, y: target.y + h / 2 };
      setMenu(null);
      setCmdMenu({
        anchor: { x: target.x - (r?.left ?? 0), y: target.y - (r?.top ?? 0), w, h },
        align,
        flow: screenToFlowPosition(client),
      });
    },
    [present, lock, screenToFlowPosition, wrapperRef],
  );

  // Double-click on empty canvas opens the command palette at the pointer.
  const onPaneDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.classList?.contains('react-flow__pane') && t.dataset?.boardPane == null) return;
      e.preventDefault();
      openCommandMenu({ x: e.clientX, y: e.clientY });
    },
    [openCommandMenu],
  );

  // Console tidy re-docks the grid (forgets drag-reorders) — the freeform
  // auto-arrange would fight the docked columns.
  const tidyCanvas = useCallback(() => {
    if (consoleMode) window.dispatchEvent(new CustomEvent('studio-reset-arrangement'));
    else reset();
  }, [consoleMode, reset]);

  const commandActions = useMemo<CommandSection[]>(
    () => [
      {
        id: 'actions',
        label: 'Canvas',
        items: [
          {
            id: 'act:fit',
            label: 'Fit view',
            icon: <MaximizeIcon className="h-4 w-4" />,
            keywords: 'zoom fit center',
            onSelect: () => fitCanvas(),
          },
          ...(canModify
            ? [
                {
                  id: 'act:tidy',
                  label: 'Tidy layout',
                  icon: <LayoutGridIcon className="h-4 w-4" />,
                  keywords: 'auto arrange organize',
                  onSelect: () => tidyCanvas(),
                },
              ]
            : []),
          // The console grid always fills the band — freeform fill would fight it.
          ...(consoleMode || !canModify
            ? []
            : [
                {
                  id: 'act:fill',
                  label: 'Fill canvas with panels',
                  icon: <LayoutDashboardIcon className="h-4 w-4" />,
                  keywords: 'tile spread',
                  onSelect: () => onFillCanvas(),
                },
              ]),
        ],
      },
    ],
    [fitCanvas, tidyCanvas, onFillCanvas, consoleMode, canModify],
  );

  // Catalog (the host's problems + courses) surfaced inside the interview via
  // the command palette. In a live host session picking a problem posts it to
  // the shared whiteboard; otherwise it opens the problem to review.
  const { catalog } = useCatalog();
  const { canSend: canSendBoard, sendQuestion } = useSendToBoard();
  // Read collab through a ref. Its context value changes on every inbound
  // presence op — a peer moving a cursor ticks at ~22 Hz — and `collab` in
  // `pickProblem`'s deps made that invalidate `commandCatalog`, which rebuilds
  // an entry for every problem in the catalog (~381 breadcrumb lookups, tag
  // joins and createElement calls) at that same rate.
  const collabRef = useRef(collab);
  collabRef.current = collab;
  const flowRef = useRef({ x: 240, y: 240 });
  if (cmdMenu) flowRef.current = cmdMenu.flow;

  const pickProblem = useCallback(
    (p: Item) => {
      const text = p.summary ? `${p.title} — ${p.summary}` : p.title;
      // In the interview console, drop the problem onto the shared whiteboard as
      // a card (works solo or live) rather than navigating away.
      if (isInterviewCanvas) {
        const wb = nodesRef.current.find((n) => n.data?.kind === 'whiteboard');
        if (wb) {
          collabRef.current.updateSubDocPayload(wb.id, 'whiteboard', (prev) => {
            const base = (prev as WhiteboardPayload | null) ?? emptyWhiteboardPayload();
            const migrated = migrateLegacyWhiteboardPayload(base);
            const count = migrated.strokes.length + migrated.sysElements.length;
            const at = { x: 80 + (count % 6) * 28, y: 120 + (count % 7) * 30 };
            const card = buildNativeQuestionCard(text, at, p.difficulty);
            return {
              ...base,
              strokes: [...migrated.strokes, ...card.strokes],
              sysElements: [...migrated.sysElements, ...card.sysElements],
              elements: [],
            };
          });
          recordEvent('question', `Prompt: ${p.title}`, undefined, runtime);
          return;
        }
      }
      // Only the interview console posts to the shared board; a problem canvas opens it.
      if (isInterviewCanvas && canSendBoard) sendQuestion(text, p.difficulty);
      else if (isInterviewCanvas && onProblemDrop) onProblemDrop(p.id, flowRef.current);
      else enterProblemInMode(p.id, 'visualize');
    },
    [
      isInterviewCanvas,
      collabRef,
      canSendBoard,
      sendQuestion,
      enterProblemInMode,
      onProblemDrop,
      nodesRef,
      runtime,
    ],
  );
  const commandCatalog = useMemo<CommandSection[]>(() => {
    const problemItems = catalog.items
      .filter((it) => it.kind === 'problem')
      .map((p) => {
        const course = catalog.breadcrumb(p.id).course;
        const hint = [
          p.difficulty,
          p.estimatedMinutes ? `${p.estimatedMinutes}m` : null,
          course?.title,
        ]
          .filter(Boolean)
          .join(' · ');
        return {
          id: `problem:${p.id}`,
          label: p.title,
          hint,
          icon: (<FileCode2Icon className="h-4 w-4" />) as ReactNode,
          keywords: `${p.tags.join(' ')} ${course?.title ?? ''} ${p.difficulty ?? ''} problem`,
          onSelect: () => pickProblem(p),
        };
      });
    const courseItems = catalog.courses.map((c) => {
      const count = c.topics.reduce((n, t) => n + t.items.length, 0);
      const first = c.topics.flatMap((t) => t.items)[0];
      return {
        id: `course:${c.id}`,
        label: c.title,
        hint: `${countLabel(count, 'item')} · course`,
        icon: (<GraduationCapIcon className="h-4 w-4" />) as ReactNode,
        keywords: `${c.id} topic`,
        onSelect: () => first && pickProblem(first),
      };
    });
    return [
      ...(problemItems.length
        ? [{ id: 'problems', label: 'Problems', items: problemItems, searchOnly: true }]
        : []),
      ...(courseItems.length
        ? // `catalog.courses` — called "Courses" on every other surface; this
          // palette was the only place that called them Topics.
          [{ id: 'courses', label: 'Courses', items: courseItems, searchOnly: true }]
        : []),
    ];
  }, [catalog, pickProblem]);

  const commandSections = useMemo(
    () => [...commandActions, ...commandCatalog],
    [commandActions, commandCatalog],
  );

  return {
    menu,
    setMenu,
    cmdMenu,
    setCmdMenu,
    openCommandMenu,
    onPaneDoubleClick,
    commandSections,
    tidyCanvas,
  };
}
