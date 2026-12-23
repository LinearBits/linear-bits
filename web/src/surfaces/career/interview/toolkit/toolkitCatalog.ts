/**
 * The Session Toolkit's tools as one catalog: the Tools view gallery, its tab
 * switcher, the board's tool rail and its panel all read it, so a tool is
 * named, described and coloured the same everywhere.
 */
import {
  ArrowRightFromLineIcon,
  AwardIcon,
  BarChart3Icon,
  BookOpenIcon,
  ClockIcon,
  Columns3Icon,
  DicesIcon,
  GlobeIcon,
  HeartPulseIcon,
  LinkIcon,
  LogOutIcon,
  NotebookPenIcon,
  PinIcon,
  PinOffIcon,
  RadioIcon,
  ScreenShareIcon,
  SpadeIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { IdeaColor } from '../board/ideaBoardDocument';

export type ToolkitToolId =
  'poker' | 'polls' | 'picker' | 'timer' | 'notes' | 'pulse' | 'rubric' | 'questions' | 'retro';

export type ToolkitSharing = 'everyone' | 'facilitator' | 'private';

export interface ToolkitToolConfig {
  id: ToolkitToolId;
  title: string;
  eyebrow: string;
  icon: LucideIcon;
  description: string;
  accent: string;
  /** Everyone in the room acts on it (vs. facilitator-driven or private). */
  shared: ToolkitSharing;
  /**
   * The size of the legacy board card (`kind: 'tool'`) that hosted this tool,
   * or null for tools that never had one. Tools open on the rail now; older
   * boards' cards are read with this until they move onto the rail.
   */
  card: { width: number; height: number; color: IdeaColor } | null;
  keywords: readonly string[];
}

export const TOOLKIT_CATALOG: readonly ToolkitToolConfig[] = [
  {
    id: 'poker',
    title: 'Planning poker',
    eyebrow: 'Estimation',
    icon: SpadeIcon,
    description: 'Vote on story points, reveal estimates simultaneously, and reach team consensus.',
    accent: '#6366f1',
    shared: 'everyone',
    card: { width: 720, height: 600, color: 'lavender' },
    keywords: ['estimate', 'story points', 'vote', 'sprint', 'agile', 'cards'],
  },
  {
    id: 'polls',
    title: 'Live polls',
    eyebrow: 'Decisions',
    icon: BarChart3Icon,
    description:
      'Yes/no checks, fist-of-five confidence, hire calls — everyone taps, results fold live.',
    accent: '#0ea5e9',
    shared: 'everyone',
    card: { width: 480, height: 540, color: 'sky' },
    keywords: ['poll', 'vote', 'survey', 'fist of five', 'confidence', 'hire'],
  },
  {
    id: 'picker',
    title: 'Random picker',
    eyebrow: 'Turn-taking',
    icon: DicesIcon,
    description:
      'Draw who goes next from the room with a synced spin, or shuffle a speaking order.',
    accent: '#f97316',
    shared: 'facilitator',
    card: { width: 440, height: 500, color: 'amber' },
    keywords: ['random', 'spin', 'wheel', 'shuffle', 'turn', 'speaker'],
  },
  {
    id: 'timer',
    title: 'Stage timer',
    eyebrow: 'Pacing & runbook',
    icon: ClockIcon,
    description:
      'Shared stage schedule with templates, live countdown, planned-vs-actual log and alerts.',
    accent: '#14b8a6',
    shared: 'facilitator',
    card: { width: 460, height: 540, color: 'mint' },
    keywords: ['timer', 'countdown', 'stages', 'agenda', 'timebox', 'clock'],
  },
  {
    id: 'notes',
    title: 'Session notes',
    eyebrow: 'Running record',
    icon: NotebookPenIcon,
    description:
      'Agenda, decisions, action items with owners, parking lot, and the asked-question log.',
    accent: '#8b5cf6',
    shared: 'everyone',
    card: { width: 520, height: 580, color: 'lavender' },
    keywords: ['notes', 'minutes', 'decisions', 'actions', 'parking lot', 'agenda'],
  },
  {
    id: 'pulse',
    title: 'Icebreakers & pulse',
    eyebrow: 'Warm-up',
    icon: HeartPulseIcon,
    description:
      'Open with a prompt, then everyone checks in with a mood and one word. Rounds archive.',
    accent: '#ec4899',
    shared: 'everyone',
    card: { width: 480, height: 540, color: 'rose' },
    keywords: ['icebreaker', 'mood', 'check-in', 'warm up', 'pulse', 'team'],
  },
  {
    id: 'rubric',
    title: 'Scorecard',
    eyebrow: 'Evaluation',
    icon: AwardIcon,
    description:
      'Weighted rubric with autosave, markdown export, and private-by-default panel calibration.',
    accent: '#10b981',
    shared: 'private',
    card: null,
    keywords: ['scorecard', 'rubric', 'evaluate', 'calibration'],
  },
  {
    id: 'questions',
    title: 'Question bank',
    eyebrow: 'Problem sets',
    icon: BookOpenIcon,
    description:
      'Curated and custom questions with stars, 1-click copy, and “Ask in session” logging.',
    accent: '#f59e0b',
    shared: 'everyone',
    card: null,
    keywords: ['questions', 'prompts', 'bank'],
  },
  {
    id: 'retro',
    title: 'Retro board',
    eyebrow: 'Reflection',
    icon: Columns3Icon,
    description:
      'Six templates, blind writing, dot voting, and action items — exportable as markdown.',
    accent: '#ef4444',
    shared: 'everyone',
    card: { width: 760, height: 560, color: 'rose' },
    keywords: ['retro', 'retrospective', 'start stop continue', 'dot vote', 'reflection'],
  },
];

export interface ToolkitSection {
  id: string;
  title: string;
  blurb: string;
  tools: ToolkitToolId[];
}

export const TOOLKIT_SECTIONS: readonly ToolkitSection[] = [
  {
    id: 'decide',
    title: 'Estimate & decide',
    blurb: 'Make the call together',
    tools: ['poker', 'polls', 'picker'],
  },
  {
    id: 'run',
    title: 'Run the session',
    blurb: 'Keep it on track',
    tools: ['timer', 'notes', 'pulse'],
  },
  {
    id: 'evaluate',
    title: 'Evaluate & reflect',
    blurb: 'Capture what you learned',
    tools: ['rubric', 'questions', 'retro'],
  },
];

export const TOOLKIT_SHARING_COPY: Record<ToolkitSharing, string> = {
  everyone: 'Everyone participates',
  facilitator: 'Facilitator-driven, synced to all',
  private: 'Private to you · optional panel share',
};

/**
 * One wording for the toolkit's shared actions, wherever they appear: the
 * Tools view, the board's tool rail and its panel, a tool's own header.
 */
export const TOOLKIT_COPY = {
  name: 'Session tools',
  goLive: 'Go live',
  goingLive: 'Going live…',
  joining: 'Joining…',
  leave: 'Leave session',
  invite: 'Invite link',
  copied: 'Copied',
  pin: 'Pin to rail',
  unpin: 'Unpin',
  pinned: 'Pinned',
  pinForEveryone: 'Pin for everyone',
  unpinForEveryone: 'Unpin for everyone',
  pinnedForEveryone: 'Pinned for everyone',
  showEveryone: 'Show everyone',
  results: 'Results to board',
  solo: 'Solo · only you see changes',
} as const;

/** One icon per shared action, none reused for another meaning. */
export const TOOLKIT_ICONS = {
  goLive: RadioIcon,
  leave: LogOutIcon,
  invite: LinkIcon,
  people: UsersIcon,
  pin: PinIcon,
  unpin: PinOffIcon,
  forEveryone: GlobeIcon,
  showEveryone: ScreenShareIcon,
  results: ArrowRightFromLineIcon,
} as const satisfies Record<string, LucideIcon>;

const BY_ID = new Map<string, ToolkitToolConfig>(TOOLKIT_CATALOG.map((tool) => [tool.id, tool]));

export function toolkitTool(id: unknown): ToolkitToolConfig | undefined {
  return typeof id === 'string' ? BY_ID.get(id) : undefined;
}

/** The tools a legacy board card could host. */
export const BOARD_TOOLS: readonly ToolkitToolConfig[] = TOOLKIT_CATALOG.filter(
  (tool) => tool.card !== null,
);
