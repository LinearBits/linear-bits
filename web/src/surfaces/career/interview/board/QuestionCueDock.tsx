import { memo, useLayoutEffect, useRef, useState } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CheckIcon, FlagIcon, XIcon } from 'lucide-react';
import { markCueAsked, useStudioField } from '../console/studioStore';
import type { ToolkitToolId } from '../toolkit/toolkitCatalog';
import { useBoardShareView } from './boardShareView';
import { dockPanelForTool, requestInterviewPanel, useDockPanels } from './ideaInterviewPanels';
import { setCuePinned, useCuePinned } from './pinnedToolsStore';
import type { BoardView } from './BoardViewSwitch';
import './pinned-tools.css';

/** Height of the cue strip (matches `.pinned-dock--cue`): all the board gives up for it. */
const CUE_DOCK_H = 40;

/**
 * Each mounted dock's reserve. Two board frames can mount at once, so :root
 * carries the largest and one dock's unmount never clears another's.
 */
const ROOT_RESERVES_TOKEN = createRuntimeToken<Map<symbol, number>>(
  'career/question-cue-root-reserves',
);

function writeRootReserve(rootReserves: Map<symbol, number>): void {
  const root = document.documentElement;
  if (rootReserves.size === 0) root.style.removeProperty('--pinned-dock-bottom');
  else root.style.setProperty('--pinned-dock-bottom', `${Math.max(...rootReserves.values())}px`);
}

interface QuestionCueDockProps {
  /** Opens the question bank beside the board (on the tool rail), off an interview's board. */
  onOpenTool: (tool: ToolkitToolId) => void;
  boardView: BoardView;
  /** A live candidate never sees the interviewer's cue, whatever this browser has pinned. */
  hidden?: boolean;
}

/**
 * The question being asked now, docked in a slim strip along the bottom of the
 * board. Every other pinned tool lives on the board's tool rail; the cue is
 * studio state with no toolkit tool of its own. The board shrinks by the
 * strip, so no card hides under it.
 */
export const QuestionCueDock = memo(function QuestionCueDock({
  onOpenTool,
  boardView,
  hidden = false,
}: QuestionCueDockProps) {
  const runtime = useAppRuntime();
  const pinned = useCuePinned();
  const activeCue = useStudioField('activeCue');
  const { screenSafe } = useBoardShareView();
  const dockRef = useRef<HTMLElement>(null);
  const [writer] = useState(() => Symbol('question-cue-dock'));
  const visible = pinned && !hidden && !screenSafe && boardView !== 'tools';
  const reserve = visible ? CUE_DOCK_H : 0;
  // On an interview's board the bank is the studio session's, in the mode dock.
  const bankInDock = dockPanelForTool('questions', useDockPanels());

  // Written on the frame (the dock's parent) so the board surfaces, the camera
  // and the tiler read one number; portalled fixed HUDs read it from :root.
  useLayoutEffect(() => {
    const host = dockRef.current?.parentElement ?? null;
    if (!host) return;
    const rootReserves = runtime.get(ROOT_RESERVES_TOKEN, () => new Map());
    host.style.setProperty('--pinned-dock-reserve', `${reserve}px`);
    rootReserves.set(writer, reserve);
    writeRootReserve(rootReserves);
    return () => {
      host.style.removeProperty('--pinned-dock-reserve');
      rootReserves.delete(writer);
      writeRootReserve(rootReserves);
    };
  }, [reserve, runtime, writer]);

  return (
    <aside
      ref={dockRef}
      aria-label="Question cue"
      hidden={!visible}
      className="pinned-dock pinned-dock--cue"
    >
      {visible ? (
        <>
          <span className="pinned-dock__title">
            <FlagIcon size={12} aria-hidden /> Question cue
          </span>
          <p
            className="pinned-dock__cue"
            data-empty={activeCue ? undefined : true}
            title={activeCue?.text}
          >
            {activeCue?.text ?? 'No question cued yet'}
          </p>
          {activeCue?.asked ? <span className="pinned-dock__muted">Asked</span> : null}
          {activeCue && !activeCue.asked ? (
            <button
              tabIndex={0}
              type="button"
              className="pinned-dock__btn"
              onClick={() => markCueAsked(runtime)}
            >
              <CheckIcon size={12} aria-hidden /> Mark asked
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="pinned-dock__btn"
            onClick={() =>
              bankInDock
                ? requestInterviewPanel(bankInDock, { add: false })
                : onOpenTool('questions')
            }
            aria-label={
              bankInDock
                ? 'Open the question bank in the dock'
                : 'Open the question bank beside the board'
            }
          >
            {activeCue ? 'Question bank ↗' : 'Pick from bank ↗'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className="pinned-dock__icon-btn"
            onClick={() => setCuePinned(false)}
            aria-label="Unpin Question cue"
          >
            <XIcon size={13} />
          </button>
        </>
      ) : null}
    </aside>
  );
});
