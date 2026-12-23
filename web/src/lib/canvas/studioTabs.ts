import { BookOpenIcon, GraduationCapIcon, PlayIcon, type LucideIcon } from 'lucide-react';

/**
 * The Learn Studio is a single full-bleed surface with a grouped view picker in the
 * top bar. Every view is driven by data the plugin already exposes (record/View/quiz/
 * codePieces/patterns/progress) — no new per-plugin authoring.
 */
type StudioGroupId = 'start' | 'build' | 'practice' | 'reference';

/** How LearnStudio renders the tab body. */
type StudioRender = 'overview' | 'panel';

/** A tab is hidden unless the underlying studio data is present. */
type StudioNeed = 'source';

export interface StudioTab {
  id: string;
  label: string;
  icon: LucideIcon;
  group: StudioGroupId;
  render: StudioRender;
  /** PanelBody kind for `render: 'panel'` tabs. */
  kind?: string;
  need?: StudioNeed;
}

export const STUDIO_TABS: StudioTab[] = [
  // Start
  { id: 'overview', label: 'Understand', icon: BookOpenIcon, group: 'start', render: 'overview' },
  // Run — standalone code runner (editor + run output + test input).
  {
    id: 'run',
    label: 'Run',
    icon: PlayIcon,
    group: 'build',
    render: 'panel',
    kind: 'run',
    need: 'source',
  },
  // Reference (Pattern · Cheat sheet · Hints merged into one panel)
  {
    id: 'pattern',
    label: 'Reference',
    icon: GraduationCapIcon,
    group: 'reference',
    render: 'panel',
    kind: 'pattern',
  },
];

export interface StudioAvailability {
  hasSource: boolean;
  /** Kept for callers that still resolve pieces; Build sub-modes consume it. */
  hasPieces: boolean;
}

export function isTabAvailable(tab: StudioTab, a: StudioAvailability): boolean {
  if (tab.need === 'source') return a.hasSource;
  return true;
}

/**
 * The spine is what this PROBLEM can offer, not what this viewer may do with
 * it. Run is present whenever the problem has source, and a viewer without
 * practice access reaches it and finds it locked.
 *
 * Removing the stage instead would hide the drill from the person we want to
 * sell it to, and it cost a compensating dance elsewhere: a `?tab=run` deep
 * link pointed at a stage that no longer existed, so the canvas had to raise a
 * dialog and hold the URL across an OAuth round-trip rather than simply
 * rendering the locked stage the link asked for.
 */
export function studioSpineIds(availability: StudioAvailability): Set<string> {
  const ids = new Set<string>(['overview']);
  // Run owns both the code runner and optional guided Type-along workspace.
  if (availability.hasSource) ids.add('run');
  return ids;
}

/**
 * Primary learning spine on the card dashboard.
 * Arc edges and advancePractice walk this path only — not every studio tab.
 */
export const SPINE_ORDER = ['overview', 'run'] as const;

/** Map a spine / tab id to the live stage id on the learn canvas. */
export function spineNodeId(tabId: string): string {
  return tabId;
}
