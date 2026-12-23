/**
 * Interview console "channels" — each interview panel kind is a colored track,
 * DAW-style. This is the SINGLE source of truth: the rack icon, header meta
 * label, stage-mute flag, and legacy aliases are all derived from here, so a new
 * channel is added in exactly one place.
 */
import {
  ClipboardCheckIcon,
  ClipboardListIcon,
  Code2Icon,
  FileTextIcon,
  GaugeIcon,
  HelpCircleIcon,
  ListOrderedIcon,
  PanelsTopLeftIcon,
  PencilLineIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
  type LucideIcon,
} from 'lucide-react';

export interface ConsoleChannel {
  /** Panel kind on the canvas. */
  kind: string;
  /** Short rack label. */
  label: string;
  /** Track color (CSS color / var). */
  color: string;
  /** Rack icon. */
  icon: LucideIcon;
  /** Mono header meta label. */
  meta: string;
  /** Muted in Stage Mode (candidate-clean view). */
  stageMuted?: boolean;
  /** Exists only while preparing — removed from the board when the room starts. */
  prepOnly?: boolean;
  /**
   * Folded into another card's body. Boards saved before the merge still carry
   * the node; the tiler hides it and focus requests resolve to the host card.
   */
  mergedInto?: string;
}

export const CONSOLE_CHANNELS: ConsoleChannel[] = [
  {
    kind: 'workbench',
    label: 'Prompt',
    color: 'var(--accent)',
    icon: FileTextIcon,
    meta: 'Prompt',
  },
  { kind: 'collab-code', label: 'Code', color: 'var(--ring)', icon: Code2Icon, meta: 'Code' },
  {
    kind: 'whiteboard',
    label: 'Board',
    color: 'oklch(0.65 0.14 300)',
    icon: PencilLineIcon,
    meta: 'Board',
  },
  {
    kind: 'notes',
    label: 'Notes',
    color: 'var(--warn)',
    icon: StickyNoteIcon,
    meta: 'Notes',
    stageMuted: true,
  },
  {
    kind: 'interview-session',
    label: 'Session',
    color: 'var(--good)',
    icon: PanelsTopLeftIcon,
    meta: 'Session',
    stageMuted: true,
  },
  {
    kind: 'interview-evaluation',
    label: 'Review',
    color: 'oklch(0.62 0.15 145)',
    icon: ClipboardCheckIcon,
    meta: 'Review',
    stageMuted: true,
  },
  // Setup channels — the prep "form" as canvas cards. Appended AFTER the six
  // live channels so the 1–6 hotkeys keep their indexes; removed on room start.
  // Three cards: Setup (brief + loop), Plan (run of show + questions) and the
  // Session channel's launch body (readiness + room access).
  {
    kind: 'prep-brief',
    label: 'Setup',
    color: 'var(--accent)',
    icon: ClipboardListIcon,
    meta: 'Setup',
    stageMuted: true,
    prepOnly: true,
  },
  {
    kind: 'prep-loop',
    label: 'Loop',
    color: 'var(--ring)',
    icon: GaugeIcon,
    meta: 'Setup',
    stageMuted: true,
    prepOnly: true,
    mergedInto: 'prep-brief',
  },
  {
    kind: 'prep-agenda',
    label: 'Plan',
    color: 'oklch(0.65 0.14 300)',
    icon: ListOrderedIcon,
    meta: 'Setup',
    stageMuted: true,
    prepOnly: true,
  },
  {
    kind: 'prep-questions',
    label: 'Questions',
    color: 'var(--good)',
    icon: HelpCircleIcon,
    meta: 'Setup',
    stageMuted: true,
    prepOnly: true,
    mergedInto: 'prep-agenda',
  },
  {
    kind: 'prep-defaults',
    label: 'Access',
    color: 'var(--warn)',
    icon: ShieldCheckIcon,
    meta: 'Setup',
    stageMuted: true,
    prepOnly: true,
    mergedInto: 'interview-session',
  },
];

/** Host-only channels muted in Stage Mode (candidate-clean view) — derived. */
export const STAGE_MUTE_CHANNELS = CONSOLE_CHANNELS.filter((c) => c.stageMuted).map((c) => c.kind);

/**
 * Prep focus lanes — setup mode shows one lane of cards at a time instead of
 * the whole form, so the board never crowds. `all` restores the full grid.
 * Kinds are canonical channel kinds; `interview-session` is the launch card.
 */
export type PrepFocus = 'setup' | 'content' | 'launch' | 'all';

export const PREP_FOCUS_ORDER: PrepFocus[] = ['setup', 'content', 'launch', 'all'];

export const PREP_FOCUS_LANES: Record<Exclude<PrepFocus, 'all'>, string[]> = {
  setup: ['prep-brief'],
  content: ['prep-agenda'],
  launch: ['interview-session'],
};

/** The lane containing a (canonical) channel kind, if any. */
export function prepFocusLaneFor(kind: string | undefined): Exclude<PrepFocus, 'all'> | null {
  const canonical = canonicalChannelKind(prepCardKind(kind));
  if (!canonical) return null;
  for (const lane of Object.keys(PREP_FOCUS_LANES) as Exclude<PrepFocus, 'all'>[]) {
    if (PREP_FOCUS_LANES[lane].includes(canonical)) return lane;
  }
  return null;
}

/** Setup cards shown on the board — derived (merged sections excluded). */
export const PREP_CHANNELS = CONSOLE_CHANNELS.filter((c) => c.prepOnly && !c.mergedInto);
/** Every setup-time kind, merged ones included — all leave the board on room start. */
export const PREP_CHANNEL_KINDS = CONSOLE_CHANNELS.filter((c) => c.prepOnly).map((c) => c.kind);

/** The live console channels (rack hotkeys 1–6 map to these) — derived. */
export const LIVE_CHANNELS = CONSOLE_CHANNELS.filter((c) => !c.prepOnly);

const BY_KIND: Record<string, ConsoleChannel> = Object.fromEntries(
  CONSOLE_CHANNELS.map((c) => [c.kind, c]),
);

/** Legacy granular kinds → canonical grouped channels. */
const ALIAS: Record<string, string> = {
  problem: 'workbench',
  code: 'collab-code',
  scratch: 'collab-code',
  reassemble: 'collab-code',
  recall: 'collab-code',
  'interview-room': 'interview-session',
  'interview-resume': 'interview-session',
  'interview-timeline': 'interview-session',
  'interview-export': 'interview-session',
  // Session-group tabs — alias so a stray standalone board node still docks to the
  // Session channel instead of drifting off-rack.
  'interview-brief': 'interview-session',
  'interview-questions': 'interview-session',
  'interview-notes': 'interview-session',
  'interview-scorecard': 'interview-evaluation',
  'interview-coverage': 'interview-evaluation',
  'interview-recap': 'interview-evaluation',
};

/**
 * The card that hosts a prep section: `prep-loop` lives inside the Setup card,
 * `prep-questions` inside Plan, `prep-defaults` inside Launch. Any other kind
 * is its own card.
 */
export function prepCardKind(kind: string | undefined): string | undefined {
  if (!kind) return kind;
  return BY_KIND[kind]?.mergedInto ?? kind;
}

/** A section folded into another card — its legacy node never docks. */
export function isMergedPrepKind(kind: string | undefined): boolean {
  return !!kind && !!BY_KIND[kind]?.mergedInto;
}

export function channelFor(kind: string | undefined): ConsoleChannel | undefined {
  if (!kind) return undefined;
  return BY_KIND[kind] ?? BY_KIND[ALIAS[kind] ?? ''];
}

export function channelColor(kind: string | undefined): string | undefined {
  return channelFor(kind)?.color;
}

export function canonicalChannelKind(kind: string | undefined): string | undefined {
  if (!kind) return undefined;
  return channelFor(kind)?.kind;
}
