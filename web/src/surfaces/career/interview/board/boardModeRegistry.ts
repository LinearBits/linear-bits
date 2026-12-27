/**
 * Modes for the Ideas board: Interview, Retrospective, Study, Workshop, Freeform.
 *
 * A mode is data, not a new page or toolbar. Switching mode changes:
 * 1. Which private forms are pinned in the bottom dock (and how they group).
 * 2. Which templates are offered first in the gallery.
 * The left rail keeps one fixed set of inserts in every mode.
 *
 * The canvas stays the shared working surface. Forms that are never shared with
 * the room are kept in the bottom dock, visible only to the host/interviewer.
 */
import {
  BookOpenIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  DownloadIcon,
  EyeIcon,
  FileSearchIcon,
  FileTextIcon,
  HelpCircleIcon,
  HistoryIcon,
  LayoutGridIcon,
  ListChecksIcon,
  ListOrderedIcon,
  RotateCcwIcon,
  SparklesIcon,
  StickyNoteIcon,
  TimerIcon,
  VoteIcon,
  type LucideIcon,
} from 'lucide-react';

export type BoardModeId = 'interview' | 'retro' | 'study' | 'workshop' | 'freeform';

interface DockClusterSpec {
  id: string;
  label: string;
  tabIds: readonly string[];
}

/** One tab of a mode's bottom dock. `bodyKind` names the interview panel body it renders. */
export interface DockTabSpec {
  id: string;
  label: string;
  icon: LucideIcon;
  bodyKind?: string | undefined;
}

const INTERVIEW_DOCK: readonly DockTabSpec[] = [
  { id: 'setup', label: 'Setup', icon: ClipboardListIcon, bodyKind: 'prep-brief' },
  { id: 'plan', label: 'Plan', icon: ListOrderedIcon, bodyKind: 'prep-agenda' },
  { id: 'launch', label: 'Launch & room', icon: DoorOpenIcon, bodyKind: 'prep-launch' },
  { id: 'notes', label: 'Private notes', icon: StickyNoteIcon, bodyKind: 'interview-notes' },
  { id: 'resume', label: 'Résumé analysis', icon: FileSearchIcon, bodyKind: 'interview-resume' },
  {
    id: 'questions',
    label: 'Question bank',
    icon: HelpCircleIcon,
    bodyKind: 'interview-questions',
  },
  {
    id: 'scorecard',
    label: 'Scorecard',
    icon: ClipboardCheckIcon,
    bodyKind: 'interview-scorecard',
  },
  { id: 'coverage', label: 'Coverage', icon: ListChecksIcon, bodyKind: 'interview-coverage' },
  { id: 'recap', label: 'Recap / debrief', icon: FileTextIcon, bodyKind: 'interview-recap' },
  { id: 'timeline', label: 'Timeline', icon: HistoryIcon, bodyKind: 'interview-timeline' },
];

const RETRO_DOCK: readonly DockTabSpec[] = [
  { id: 'reveal', label: 'Blind / reveal', icon: EyeIcon },
  { id: 'tally', label: 'Vote tally', icon: VoteIcon },
  { id: 'export', label: 'Action items', icon: DownloadIcon },
  { id: 'timer', label: 'Stage timer', icon: TimerIcon },
];

// Not `notes`: that id names the interviewer's private notes panel, which only
// Interview's dock may open.
const STUDY_DOCK: readonly DockTabSpec[] = [
  { id: 'session-notes', label: 'Session notes', icon: StickyNoteIcon },
];

const ids = (tabs: readonly DockTabSpec[]) => tabs.map((tab) => tab.id);

export interface BoardModeDefinition {
  id: BoardModeId;
  label: string;
  tagline: string;
  description: string;
  icon: LucideIcon;
  /** Template IDs featured at the top of the gallery for this mode. */
  featuredTemplates: readonly string[];
  /** The bottom dock's tabs for the host/facilitator, in order: the dock renders these. */
  dockTabSpecs: readonly DockTabSpec[];
  /** The same tabs' ids (which interview panels this mode offers). */
  dockTabs: readonly string[];
  /** Modular cluster groups for bottom console pills. */
  clusters?: readonly DockClusterSpec[] | undefined;
  /** Whether this mode has a bottom dock for private/facilitator forms. */
  hasDock: boolean;
  requiresPro?: boolean | undefined;
}

export const BOARD_MODES: readonly BoardModeDefinition[] = [
  {
    id: 'interview',
    label: 'Interview',
    tagline: 'Technical & behavioral loop',
    description:
      'Shared problem, code and sketch; modular interview setup, questions, notes and scorecard.',
    icon: ClipboardCheckIcon,
    featuredTemplates: [
      'interview-room',
      'coding-interview',
      'system-design',
      'behavioral-star',
      'star-story-bank',
      'hiring-evidence-tree',
      'debrief-calibration',
    ],
    dockTabSpecs: INTERVIEW_DOCK,
    dockTabs: ids(INTERVIEW_DOCK),
    clusters: [
      { id: 'prep', label: 'Prep & setup', tabIds: ['setup', 'plan', 'launch'] },
      { id: 'live', label: 'Live interview', tabIds: ['notes', 'questions', 'resume'] },
      { id: 'eval', label: 'Evaluation', tabIds: ['scorecard', 'coverage', 'recap', 'timeline'] },
    ],
    hasDock: true,
  },
  {
    id: 'retro',
    label: 'Retrospective',
    tagline: 'Sprint retro & debrief',
    description:
      'Shared columns and sticky notes on the canvas; the dock runs the Retro Board tool (blind-write, phases, dot-vote tally, action items) and a stage timer.',
    icon: RotateCcwIcon,
    featuredTemplates: [
      'retro',
      'went-well',
      'glad-sad-mad',
      'start-stop-continue',
      '4ls',
      'sailboat',
      'incident-timeline',
    ],
    dockTabSpecs: RETRO_DOCK,
    dockTabs: ids(RETRO_DOCK),
    clusters: [
      { id: 'facilitate', label: 'Facilitation', tabIds: ['reveal', 'tally', 'export', 'timer'] },
    ],
    hasDock: true,
  },
  {
    id: 'study',
    label: 'Study',
    tagline: 'Peer study & practice',
    description: 'Shared brief, problems and memory rooms on the canvas; private recall and notes.',
    icon: BookOpenIcon,
    featuredTemplates: [
      'problem-solving',
      'pattern-notebook',
      'study-plan',
      'mind-map',
      'star-story-bank',
    ],
    dockTabSpecs: STUDY_DOCK,
    dockTabs: ids(STUDY_DOCK),
    clusters: [{ id: 'study', label: 'Study tools', tabIds: ['session-notes'] }],
    hasDock: true,
  },
  {
    id: 'workshop',
    label: 'Workshop',
    tagline: 'Brainstorm & decision',
    description:
      'Open collaborative planning, brainstorming and decision matrices with no pinned private chrome.',
    icon: SparklesIcon,
    featuredTemplates: [
      'brainstorm',
      'impact-effort',
      'decision-matrix',
      'pre-mortem',
      'user-journey',
      'okrs',
    ],
    dockTabSpecs: [],
    dockTabs: [],
    clusters: [],
    hasDock: false,
  },
  {
    id: 'freeform',
    label: 'Freeform',
    tagline: 'Clean collaborative canvas',
    description: 'Minimal, unencumbered canvas with quick tools and no pinned facilitator forms.',
    icon: LayoutGridIcon,
    featuredTemplates: ['kanban', 'project-kickoff', 'sprint-planning', 'brainstorm', 'mind-map'],
    dockTabSpecs: [],
    dockTabs: [],
    clusters: [],
    hasDock: false,
  },
];

const BY_ID = new Map<BoardModeId, BoardModeDefinition>(BOARD_MODES.map((mode) => [mode.id, mode]));

export function getBoardMode(id: string | null | undefined): BoardModeDefinition {
  if (id && BY_ID.has(id as BoardModeId)) {
    return BY_ID.get(id as BoardModeId)!;
  }
  return BOARD_MODES[0]!;
}
