import {
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { countLabel } from '@/lib/utils/plural';
import { CardListPeek } from './boardPeeks';
import { kindLabel, MIN_ZOOM, noteSize, type Viewport } from './ideaBoardSurfaceModel';
import { BoardMarkdownPeek, BoardSlidesPeek } from './ideaBoardSurfaceParts';
import { nodeKind } from './ideaNodeKinds';
import { useBoardAudience } from './useBoardAudience';
import { useHoverPeek } from './useHoverPeek';
import type { BoardCamera } from './useIdeaBoardCamera';
import { useIdeaBoardDeck } from './useIdeaBoardDeck';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useIdeaBoardPresentation } from './useIdeaBoardPresentation';

export function useIdeaBoardPresentationFlow({
  active,
  canEdit,
  board,
  viewerBoard,
  boardTitle,
  collab,
  stageRef,
  viewportRef,
  camera,
  presentingRef,
  cancelShowMotionRef,
  exportOpen,
  focusOnly,
  chromePopover,
  setShowing,
  onStartShow,
  notify,
}: {
  active: boolean;
  canEdit: boolean;
  board: IdeaBoardApi;
  viewerBoard: IdeaBoardApi;
  boardTitle: () => string;
  collab: ReturnType<typeof useCanvasCollab>;
  stageRef: RefObject<HTMLDivElement | null>;
  viewportRef: MutableRefObject<Viewport>;
  camera: BoardCamera;
  presentingRef: MutableRefObject<boolean>;
  cancelShowMotionRef: MutableRefObject<() => void>;
  exportOpen: boolean;
  focusOnly: boolean;
  chromePopover: 'share' | null;
  setShowing: Dispatch<SetStateAction<boolean>>;
  onStartShow: () => void;
  notify: (message: string) => void;
}) {
  const mayPresent = canEdit && board.guestAccess === 'edit';
  const deck = useIdeaBoardDeck(
    board.doc,
    mayPresent,
    board.localDoc,
    (ref) => {
      const split = ref.indexOf(':');
      const kind = ref.slice(0, split);
      return (
        (kind === 'card' || kind === 'section') && board.layerOf(ref.slice(split + 1)) !== 'shared'
      );
    },
    board.activePage,
    board.isSolo || collab.isHost,
  );
  const [slidesOpen, setSlidesOpen] = useState(false);
  const othersShowRef = useRef<{ name: string } | null>(null);
  const presentation = useIdeaBoardPresentation({
    notes: viewerBoard.notes,
    sections: viewerBoard.sections,
    sizeOf: noteSize,
    kindLabel,
    deck: deck.deck,
    doc: board.doc,
    page: board.activePage,
    live: {
      selfId: collab.self?.id ?? '',
      name: collab.self?.name || 'Presenter',
      enabled: mayPresent && !board.isSolo,
      page: board.activePage,
    },
    active,
    ready: board.ready,
    stageRef,
    viewportRef,
    camera,
    minZoom: MIN_ZOOM,
    onStart: () => {
      const taken = othersShowRef.current;
      if (taken && mayPresent && !board.isSolo)
        notify(`You took over the show from ${taken.name} — the room follows yours now`);
      setShowing(true);
      setSlidesOpen(false);
      onStartShow();
    },
    onEnd: () => setShowing(false),
    onTakenOver: (name) =>
      notify(`${name} took over the show — the room follows theirs; yours stays on this screen`),
  });
  presentingRef.current = presentation.presenting;
  cancelShowMotionRef.current = presentation.cancelMotion;

  const rosterIds = useMemo(() => (collab.players ?? []).map((p) => p.id), [collab.players]);
  const audience = useBoardAudience({
    doc: board.isSolo ? null : board.doc,
    selfId: collab.self?.id ?? '',
    rosterIds,
    presenting: presentation.presenting,
    active,
    stageRef,
    camera,
    minZoom: MIN_ZOOM,
    page: board.activePage,
    onPage: board.setActivePage,
  });
  othersShowRef.current = audience.live;

  const presentPeek = useHoverPeek({
    title: 'Preview · slides',
    placement: 'below-end',
    disabled: presentation.presenting,
    render: () => (
      <BoardSlidesPeek
        notes={viewerBoard.notes}
        sections={board.sections}
        deck={deck.deck}
        page={board.activePage}
      />
    ),
  });
  const exportPeek = useHoverPeek({
    title: 'Will export',
    placement: 'below-end',
    disabled: exportOpen || !board.ready,
    render: () => <BoardMarkdownPeek title={boardTitle()} board={viewerBoard} />,
  });
  const focusPeek = useHoverPeek({
    title: 'Starred',
    render: () => {
      const starred = viewerBoard.notes.filter((note) => note.priority);
      return (
        <CardListPeek
          headline={`${starred.length} starred ${starred.length === 1 ? 'card' : 'cards'}`}
          notes={starred}
          kindLabel={(kind) => nodeKind(kind).label}
          empty="Star a card (its ★ action) to keep it in focus."
          foot={focusOnly ? 'Click to show every card again' : 'Click to show only these'}
        />
      );
    },
  });
  const sharePeek = useHoverPeek({
    title: 'Share',
    placement: 'below-end',
    disabled: chromePopover === 'share',
    render: () => (
      <>
        <p className="hover-peek__headline">
          {countLabel(board.notes.length, 'card')} · {countLabel(board.sections.length, 'section')}{' '}
          · {countLabel(board.links.length, 'link')}
        </p>
        <span className="hover-peek__foot">
          A link that carries the whole board, or JSON and Markdown to import elsewhere
        </span>
      </>
    ),
  });

  return {
    mayPresent,
    deck,
    slidesOpen,
    setSlidesOpen,
    presentation,
    audience,
    presentPeek,
    exportPeek,
    focusPeek,
    sharePeek,
  };
}
