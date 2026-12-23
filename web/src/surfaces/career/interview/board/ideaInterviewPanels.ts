/**
 * The interview panels an Ideas-board card can host. These are the parts of
 * the retired interview canvas worth keeping — prep, the live session tools
 * and the debrief — each rendered by its existing panel body and backed by the
 * same interview session, so a card here and the old canvas pane share state.
 */
import {
  ClipboardCheckIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  FileSearchIcon,
  FileTextIcon,
  HelpCircleIcon,
  ListChecksIcon,
  ListOrderedIcon,
  HistoryIcon,
  StickyNoteIcon,
  TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { FeatureKey } from '../console/consoleConfig';
import {
  type IdeaBoardSnapshot,
  type IdeaColor,
  type IdeaNote,
  type IdeaNoteMetaPatch,
} from './ideaBoardDocument';

export type InterviewPanelId =
  | 'setup'
  | 'plan'
  | 'launch'
  | 'brief'
  | 'questions'
  | 'notes'
  | 'resume'
  | 'scorecard'
  | 'coverage'
  | 'recap'
  | 'timeline';

export type InterviewPanelPhase = 'prep' | 'live' | 'review';

export interface InterviewPanel {
  id: InterviewPanelId;
  label: string;
  description: string;
  icon: LucideIcon;
  color: IdeaColor;
  phase: InterviewPanelPhase;
  /** Panel-body kind rendered by `INTERVIEW_PANEL_BODIES`. */
  bodyKind: string;
  /** Body once the room is live, when it differs (Launch turns into room controls). */
  liveBodyKind?: string | undefined;
  size: { width: number; height: number };
  keywords: string[];
  /** Console setting that switches this tool off (Console settings → features). */
  feature?: FeatureKey | undefined;
}

export const INTERVIEW_PANELS: readonly InterviewPanel[] = [
  {
    id: 'setup',
    label: 'Interview setup',
    description: 'Role, candidate, loop length and focus areas.',
    icon: ClipboardListIcon,
    color: 'lavender',
    phase: 'prep',
    bodyKind: 'prep-brief',
    size: { width: 440, height: 520 },
    keywords: ['prep', 'brief', 'role', 'candidate', 'loop', 'setup'],
  },
  {
    id: 'plan',
    label: 'Interview plan',
    description: 'Run of show and the questions you mean to ask.',
    icon: ListOrderedIcon,
    color: 'lavender',
    phase: 'prep',
    bodyKind: 'prep-agenda',
    size: { width: 480, height: 540 },
    keywords: ['agenda', 'run of show', 'plan', 'questions', 'prep'],
  },
  {
    id: 'launch',
    label: 'Launch & room',
    description: 'Readiness check and Start; once live, invite, admit and room access.',
    icon: DoorOpenIcon,
    color: 'mint',
    phase: 'prep',
    bodyKind: 'prep-launch',
    liveBodyKind: 'interview-room',
    size: { width: 400, height: 460 },
    keywords: ['start', 'launch', 'room', 'invite', 'admit', 'guests', 'link'],
  },
  {
    id: 'brief',
    label: 'Agenda & clock',
    description: 'The live agenda with section timing.',
    icon: TimerIcon,
    color: 'sky',
    phase: 'live',
    bodyKind: 'interview-brief',
    size: { width: 380, height: 420 },
    keywords: ['agenda', 'timer', 'clock', 'sections', 'brief'],
  },
  {
    id: 'questions',
    label: 'Question bank',
    description: 'Search, ask and mark questions; follow-ups from answers.',
    icon: HelpCircleIcon,
    color: 'sky',
    phase: 'live',
    bodyKind: 'interview-questions',
    size: { width: 420, height: 520 },
    keywords: ['questions', 'bank', 'ask', 'follow-up', 'library'],
  },
  {
    id: 'notes',
    label: 'Interviewer notes',
    description: 'Private, timestamped notes tied to each question.',
    icon: StickyNoteIcon,
    color: 'sun',
    phase: 'live',
    bodyKind: 'interview-notes',
    size: { width: 400, height: 460 },
    keywords: ['notes', 'private', 'timestamp', 'evidence'],
  },
  {
    id: 'resume',
    label: 'Résumé analysis',
    description: 'In the room: paste a résumé and job post to draft targeted questions.',
    icon: FileSearchIcon,
    color: 'sky',
    phase: 'live',
    bodyKind: 'interview-resume',
    size: { width: 420, height: 480 },
    keywords: ['resume', 'cv', 'job description', 'analysis', 'questions'],
  },
  {
    id: 'scorecard',
    label: 'Scorecard',
    description: 'Rate each criterion with comments; weighted total and recommendation.',
    icon: ClipboardCheckIcon,
    color: 'mint',
    phase: 'review',
    bodyKind: 'interview-scorecard',
    size: { width: 440, height: 560 },
    keywords: ['scorecard', 'rubric', 'rating', 'criteria', 'hire', 'evaluate'],
  },
  {
    id: 'coverage',
    label: 'Coverage',
    description: 'Which planned questions were asked, by category.',
    icon: ListChecksIcon,
    color: 'mint',
    phase: 'review',
    bodyKind: 'interview-coverage',
    size: { width: 360, height: 360 },
    feature: 'coverage',
    keywords: ['coverage', 'asked', 'progress', 'categories'],
  },
  {
    id: 'recap',
    label: 'Recap',
    description: 'A debrief draft from scores, notes and coverage, ready to export.',
    icon: FileTextIcon,
    color: 'amber',
    phase: 'review',
    bodyKind: 'interview-recap',
    size: { width: 440, height: 520 },
    feature: 'debrief',
    keywords: ['recap', 'debrief', 'summary', 'export', 'handoff'],
  },
  {
    id: 'timeline',
    label: 'Timeline',
    description: 'Beats, markers and saved audio takes from the session.',
    icon: HistoryIcon,
    color: 'amber',
    phase: 'review',
    bodyKind: 'interview-timeline',
    size: { width: 400, height: 460 },
    keywords: ['timeline', 'beats', 'markers', 'recording', 'audio', 'replay'],
  },
];

const BY_ID = new Map<string, InterviewPanel>(INTERVIEW_PANELS.map((panel) => [panel.id, panel]));

export const INTERVIEW_PANEL_PHASE_LABEL: Record<InterviewPanelPhase, string> = {
  prep: 'Prep',
  live: 'Live',
  review: 'Debrief',
};

export function interviewPanel(id: unknown): InterviewPanel | undefined {
  return typeof id === 'string' ? BY_ID.get(id) : undefined;
}

/** The panel an interview card hosts (Question bank when the meta is missing or unknown). */
export function interviewPanelOf(note: Pick<IdeaNote, 'meta'>): InterviewPanel {
  return interviewPanel(note.meta.panel) ?? BY_ID.get('questions')!;
}

/**
 * The meta that moves a card to another panel. The card turns private: the
 * candidate was shown the old tool, not the one it becomes (the interviewer
 * reveals it again).
 */
export function interviewPanelPatch(
  note: Pick<IdeaNote, 'meta'>,
  panel: InterviewPanelId,
): IdeaNoteMetaPatch {
  return note.meta.revealedToCandidate === true ? { panel, revealedToCandidate: null } : { panel };
}

/**
 * The interview panel that owns an old canvas channel or prep section kind, so
 * "focus the Plan card" requests (`studio-focus-prep`) and debrief jumps land
 * on the matching board card.
 */
export function interviewPanelForKind(kind: string | undefined): InterviewPanelId | null {
  switch (kind) {
    case 'prep-brief':
    case 'prep-loop':
      return 'setup';
    case 'prep-agenda':
    case 'prep-questions':
      return 'plan';
    case 'prep-defaults':
    case 'interview-session':
    case 'interview-room':
      return 'launch';
    case 'interview-brief':
      return 'brief';
    case 'interview-questions':
      return 'questions';
    case 'interview-notes':
      return 'notes';
    case 'interview-resume':
      return 'resume';
    case 'interview-evaluation':
    case 'interview-scorecard':
      return 'scorecard';
    case 'interview-coverage':
      return 'coverage';
    case 'interview-recap':
    case 'interview-export':
      return 'recap';
    case 'interview-timeline':
      return 'timeline';
    default:
      return null;
  }
}

/** Board event asking the Ideas board to bring an interview panel card into view (adding it if missing). */
export const REVEAL_INTERVIEW_PANEL_EVENT = 'linear-pad:reveal-interview-panel';

/**
 * Ask the board to show a tool's card. `add: false` only reveals one that is
 * already there (automatic jumps such as the debrief's), so it can never pile
 * up copies of a card someone removed.
 */
export function requestInterviewPanel(
  panel: InterviewPanelId,
  options: { add?: boolean } = {},
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, {
      detail: { panel, add: options.add !== false },
    }),
  );
}

/**
 * Session Toolkit tools that copy an interview panel. The toolkit's Scorecard
 * and Question bank keep their data on this device; the panels keep it in the
 * studio session the debrief reads. (Session notes is no copy: it is the
 * session's shared minutes, apart from the interviewer's private notes.)
 */
const TOOLKIT_TWIN_PANELS: Readonly<Record<string, InterviewPanelId>> = {
  rubric: 'scorecard',
  questions: 'questions',
};

interface DockPanelsStore {
  panels: ReadonlySet<InterviewPanelId>;
  listeners: Set<() => void>;
}

const EMPTY_DOCK_PANELS: ReadonlySet<InterviewPanelId> = new Set<InterviewPanelId>([]);
const DOCK_PANELS_TOKEN = createRuntimeToken<DockPanelsStore>('career/idea-dock-panels');

function dockPanelsStoreOf(runtime: AppRuntime): DockPanelsStore {
  return runtime.get(DOCK_PANELS_TOKEN, (rt) => {
    const store: DockPanelsStore = { panels: EMPTY_DOCK_PANELS, listeners: new Set() };
    rt.onAccountReset(() => {
      store.panels = EMPTY_DOCK_PANELS;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

/**
 * The mode dock says which interview panels it serves from the studio session
 * to this viewer now (none off an interview, or before one goes live).
 */
export function publishDockPanels(
  panels: readonly InterviewPanelId[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = dockPanelsStoreOf(runtime);
  if (panels.length === store.panels.size && panels.every((panel) => store.panels.has(panel)))
    return;
  store.panels = new Set(panels);
  for (const listener of store.listeners) listener();
}

export function useDockPanels(): ReadonlySet<InterviewPanelId> {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = dockPanelsStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => dockPanelsStoreOf(runtime).panels, [runtime]);
  return useSyncExternalStore(subscribe, read, () => EMPTY_DOCK_PANELS);
}

/**
 * The dock panel a toolkit tool opens instead of its own copy, so a score
 * always lands where the debrief reads it: on an interview's board while the
 * dock serves that panel. Null elsewhere (study and solo boards, the Tools
 * page), where the tool keeps its own copy.
 */
export function dockPanelForTool(
  tool: string | null | undefined,
  panels?: ReadonlySet<InterviewPanelId>,
  runtime: AppRuntime = currentAppRuntime(),
): InterviewPanelId | null {
  const panel = tool ? TOOLKIT_TWIN_PANELS[tool] : undefined;
  const active = panels ?? dockPanelsStoreOf(runtime).panels;
  return panel && active.has(panel) ? panel : null;
}

/**
 * The board as a candidate sees it: interviewer tool cards, their links and
 * sections holding nothing else are left out. The tools' content never lives
 * in the shared document, but a candidate's board should not show the
 * interviewer's scaffolding either.
 */
export function withoutInterviewCards(
  board: IdeaBoardSnapshot,
  hide: (note: IdeaBoardSnapshot['notes'][number]) => boolean = (note) =>
    note.kind === 'interview' && note.meta?.revealedToCandidate !== true,
): IdeaBoardSnapshot {
  if (!board.notes.some(hide)) return board;
  const hidden = new Set<string>();
  const sectionsWithVisible = new Set<string>();
  const sectionsWithHidden = new Set<string>();
  const notes = board.notes.filter((note) => {
    const keep = !hide(note);
    if (!keep) hidden.add(note.id);
    if (note.sectionId) (keep ? sectionsWithVisible : sectionsWithHidden).add(note.sectionId);
    return keep;
  });
  return {
    ...board,
    notes,
    links: board.links.filter((link) => !hidden.has(link.source) && !hidden.has(link.target)),
    sections: board.sections.filter(
      (section) => sectionsWithVisible.has(section.id) || !sectionsWithHidden.has(section.id),
    ),
  };
}

/**
 * A candidate's board also leaves out Session Toolkit cards: the interviewer's
 * toolkit session holds their notes and the panel's scores, and a card would
 * offer the candidate its join code.
 */
export const isInterviewerCard = (note: {
  kind: string;
  meta?: Record<string, unknown>;
}): boolean =>
  (note.kind === 'interview' && note.meta?.revealedToCandidate !== true) || note.kind === 'tool';
