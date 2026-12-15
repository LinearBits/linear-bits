import { createContext, useContext, type ReactNode } from 'react';
import type { ScratchMarks } from '../views/useScratchMarks';

/** Where the workspace is mounted: the `/learn/scratch` page or the Quick Scratch drawer. */
export type ScratchWorkspaceVariant = 'page' | 'dialog';

/**
 * What every part of one scratch workspace can do: the host's navigation (the
 * drawer closes itself before it leaves), opening tabs in panes, and the
 * workspace's toast and import dialog. Stable while the learner works, so the
 * memoized library views that read it do not re-render on a click or a
 * keystroke elsewhere.
 */
export interface ScratchWorkspaceActions {
  readonly variant: ScratchWorkspaceVariant;
  readonly accountSyncReady: boolean;
  readonly setNotesQuery: (query: string) => void;
  /** Focuses a pane by index; the focus then follows the tab it holds. */
  readonly setFocusedPane: (pane: number) => void;
  /** Shows a tab: focuses its pane when it is already open, else opens it in the focused pane. */
  readonly openTab: (id: string) => void;
  /** Opens a tab in a pane beside the focused one, adding a pane while there is room. */
  readonly openTabToSide: (id: string) => void;
  readonly openProblem: (itemId: string) => void;
  readonly openRoom: (itemId: string) => void;
  readonly browse: () => void;
  /** Opens Problem notes beside the view the learner is in, filtered to one problem. */
  readonly jumpToNote: (title: string) => void;
  readonly showToast: (message: string) => void;
  readonly openImport: () => void;
}

const ActionsContext = createContext<ScratchWorkspaceActions | null>(null);
const MarksContext = createContext<ScratchMarks | null>(null);
/** The pane the navigator opens into, already clamped to the panes that exist. */
const FocusedPaneContext = createContext(0);
const NotesQueryContext = createContext('');

export function ScratchWorkspaceProvider({
  actions,
  marks,
  focusedPane,
  notesQuery,
  children,
}: {
  actions: ScratchWorkspaceActions;
  marks: ScratchMarks;
  focusedPane: number;
  notesQuery: string;
  children: ReactNode;
}) {
  return (
    <ActionsContext.Provider value={actions}>
      <MarksContext.Provider value={marks}>
        <FocusedPaneContext.Provider value={focusedPane}>
          <NotesQueryContext.Provider value={notesQuery}>{children}</NotesQueryContext.Provider>
        </FocusedPaneContext.Provider>
      </MarksContext.Provider>
    </ActionsContext.Provider>
  );
}

const MISSING = 'must be used inside a ScratchWorkspace';

export function useScratchActions(): ScratchWorkspaceActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error(`useScratchActions ${MISSING}`);
  return actions;
}

/** For parts that also render on their own (the stage in its tests). */
export function useOptionalScratchActions(): ScratchWorkspaceActions | null {
  return useContext(ActionsContext);
}

export function useScratchMarksState(): ScratchMarks {
  const marks = useContext(MarksContext);
  if (!marks) throw new Error(`useScratchMarksState ${MISSING}`);
  return marks;
}

export function useScratchFocusedPane(): number {
  return useContext(FocusedPaneContext);
}

export function useScratchNotesQuery(): string {
  return useContext(NotesQueryContext);
}
