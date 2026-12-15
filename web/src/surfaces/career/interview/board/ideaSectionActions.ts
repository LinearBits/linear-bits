/**
 * Pure helpers behind the section (frame) features: tidy-up grid, fit to
 * contents, member ordering, progress, top vote, planned time, phase presets,
 * duplication, Markdown and the Session Toolkit intents. No React and no Yjs —
 * `IdeaSectionFrame` turns the results into board writes (one undo step each).
 */
import type { BoardToolkitIntent } from './boardToolkitBridge';
import type {
  IdeaColor,
  IdeaKind,
  IdeaLink,
  IdeaLinkStyle,
  IdeaNote,
  IdeaSection,
  IdeaStatus,
} from './ideaBoardDocument';
import { clamp } from '@/lib/utils/clamp';

/** Same clamps as `readIdeaBoard` / `updateIdeaSection`. */
export const SECTION_LIMITS = {
  minWidth: 340,
  maxWidth: 1600,
  minFrameHeight: 280,
  maxHeight: 2000,
} as const;
/** Space between the frame edge and its cards; `top` clears the header. */
export const SECTION_INSET = { top: 60, right: 24, bottom: 24, left: 24 } as const;
/** Below this width the header goes compact (smaller title, fewer chips, 2-line description). */
export const SECTION_COMPACT_WIDTH = 480;
/** From this width the title gets the large CARTO size. */
export const SECTION_WIDE_WIDTH = 720;
/** Same cap as `addIdeaSection` (`IDEA_SECTION_LIMIT`, every page together). */
export const SECTION_MAX = 120;
/** Same cap as `addIdeaLink`. */
export const BOARD_LINK_MAX = 600;
/** Minutes a card plans for when its `meta.minutes` is not set. */
export const DEFAULT_CARD_MINUTES = 5;
/** Description metrics in idea-node-section.css: line height, side padding, average glyph width. */
const DESCRIPTION_LINE = 18;
const DESCRIPTION_GAP = 8;
const DESCRIPTION_SIDE = 48;
const DESCRIPTION_GLYPH = 6.4;
/** Gap between cards laid out by tidy-up. */
export const SECTION_GAP = 20;
/** Most cards sent to the Session Toolkit in one go. */
export const SECTION_SEND_CAP = 15;

export interface CardSize {
  width: number;
  height: number;
}
export type SizeOf = (note: IdeaNote) => CardSize;
export type Summarize = (note: IdeaNote) => string;
export type SectionSort = 'reading' | 'votes' | 'status' | 'title';
export interface SectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface SectionMove {
  id: string;
  x: number;
  y: number;
}
export interface SectionProgress {
  total: number;
  open: number;
  working: number;
  done: number;
  /** Done share, 0–100. */
  percent: number;
}

const STATUS_RANK: Record<IdeaStatus, number> = { open: 0, working: 1, done: 2 };

export function sectionMembers(notes: readonly IdeaNote[], sectionId: string): IdeaNote[] {
  return notes.filter((note) => note.sectionId === sectionId);
}

/**
 * Cards in the order people read them: rows top to bottom, each row left to
 * right. A card joins the current row when its top sits above the middle of
 * the row's first card, so slightly ragged rows still read as one.
 */
export function readingOrder(members: readonly IdeaNote[], sizeOf: SizeOf): IdeaNote[] {
  const sorted = [...members].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: IdeaNote[][] = [];
  let rowLimit = -Infinity;
  for (const note of sorted) {
    const row = rows[rows.length - 1];
    if (row && note.y < rowLimit) row.push(note);
    else {
      rows.push([note]);
      rowLimit = note.y + sizeOf(note).height / 2;
    }
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x || a.y - b.y));
}

/** Members re-ordered for a re-layout. Ties keep reading order. */
export function sortMembers(
  members: readonly IdeaNote[],
  by: SectionSort,
  sizeOf: SizeOf,
): IdeaNote[] {
  const base = readingOrder(members, sizeOf);
  if (by === 'votes') return base.sort((a, b) => b.votes.length - a.votes.length);
  if (by === 'status') return base.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
  if (by === 'title')
    return base.sort((a, b) =>
      (a.title || '').localeCompare(b.title || '', undefined, {
        sensitivity: 'base',
        numeric: true,
      }),
    );
  return base;
}

/**
 * Tidy-up: flow `ordered` cards into rows inside the frame, wrapping at its
 * right edge. The frame keeps its position; it only grows (wider when the
 * widest card does not fit, taller when the rows run past the bottom). When
 * the rows would run past the height cap, the frame widens first (up to the
 * width cap) so every card stays inside it.
 */
export function arrangeInGrid(
  section: SectionRect & { description?: string | undefined },
  ordered: readonly IdeaNote[],
  sizeOf: SizeOf,
): { moves: SectionMove[]; width: number; height: number } {
  const sizes = ordered.map(sizeOf);
  const widest = sizes.reduce((max, size) => Math.max(max, size.width), 0);
  const description = section.description ?? '';
  const flow = (width: number) => {
    const left = section.x + SECTION_INSET.left;
    const right = section.x + width - SECTION_INSET.right;
    const moves: SectionMove[] = [];
    let x = left;
    let y = section.y + sectionInsetTop({ width, description });
    let rowHeight = 0;
    ordered.forEach((note, index) => {
      const size = sizes[index]!;
      if (x > left && x + size.width > right) {
        x = left;
        y += rowHeight + SECTION_GAP;
        rowHeight = 0;
      }
      moves.push({ id: note.id, x: Math.round(x), y: Math.round(y) });
      x += size.width + SECTION_GAP;
      rowHeight = Math.max(rowHeight, size.height);
    });
    const needed = ordered.length ? y + rowHeight + SECTION_INSET.bottom - section.y : 0;
    return { moves, needed };
  };
  let width = clamp(
    Math.max(section.width, Math.ceil(widest + SECTION_INSET.left + SECTION_INSET.right)),
    SECTION_LIMITS.minWidth,
    SECTION_LIMITS.maxWidth,
  );
  let plan = flow(width);
  while (plan.needed > SECTION_LIMITS.maxHeight && width < SECTION_LIMITS.maxWidth) {
    width = Math.min(SECTION_LIMITS.maxWidth, width + SECTION_GAP);
    plan = flow(width);
  }
  const height = clamp(
    Math.max(section.height, Math.ceil(plan.needed)),
    SECTION_LIMITS.minFrameHeight,
    SECTION_LIMITS.maxHeight,
  );
  return { moves: plan.moves, width, height };
}

/** The cards' bounding box, in board coordinates. */
export function membersBounds(members: readonly IdeaNote[], sizeOf: SizeOf): SectionRect | null {
  if (!members.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const note of members) {
    const size = sizeOf(note);
    minX = Math.min(minX, note.x);
    minY = Math.min(minY, note.y);
    maxX = Math.max(maxX, note.x + size.width);
    maxY = Math.max(maxY, note.y + size.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Fit-to-contents: the frame that hugs its cards with the standard inset,
 * within the size clamps (a small group keeps the minimum frame, anchored at
 * the cards' top-left). The top inset also clears the frame's description.
 * Null when the section is empty.
 */
export function fitToMembers(
  members: readonly IdeaNote[],
  sizeOf: SizeOf,
  description = '',
): SectionRect | null {
  const bounds = membersBounds(members, sizeOf);
  if (!bounds) return null;
  const width = clamp(
    Math.ceil(bounds.width + SECTION_INSET.left + SECTION_INSET.right),
    SECTION_LIMITS.minWidth,
    SECTION_LIMITS.maxWidth,
  );
  const top = sectionInsetTop({ width, description });
  return {
    x: Math.round(bounds.x - SECTION_INSET.left),
    y: Math.round(bounds.y - top),
    width,
    height: clamp(
      Math.ceil(bounds.height + top + SECTION_INSET.bottom),
      SECTION_LIMITS.minFrameHeight,
      SECTION_LIMITS.maxHeight,
    ),
  };
}

/** Lines the static description takes (clamped like the CSS: 2 compact, 3 otherwise). */
export function descriptionLines(section: Pick<IdeaSection, 'width' | 'description'>): number {
  const text = section.description.trim();
  if (!text) return 0;
  const perLine = Math.max(12, Math.floor((section.width - DESCRIPTION_SIDE) / DESCRIPTION_GLYPH));
  const lines = text
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return Math.min(lines, section.width < SECTION_COMPACT_WIDTH ? 2 : 3);
}

/**
 * Where cards start inside the frame: below the header and, when there is
 * one, below the description. Tidy-up and fit use it; new cards should too.
 */
export function sectionInsetTop(section: Pick<IdeaSection, 'width' | 'description'>): number {
  const lines = descriptionLines(section);
  return lines ? SECTION_INSET.top + lines * DESCRIPTION_LINE + DESCRIPTION_GAP : SECTION_INSET.top;
}

export function sameRect(a: SectionRect, b: SectionRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function sectionProgress(members: readonly IdeaNote[]): SectionProgress {
  let open = 0;
  let working = 0;
  let done = 0;
  for (const note of members) {
    if (note.status === 'done') done++;
    else if (note.status === 'working') working++;
    else open++;
  }
  const total = members.length;
  return { total, open, working, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** One status for the whole frame: done when every card is, working once any has started. */
export function sectionStatus(progress: SectionProgress): IdeaStatus {
  if (progress.total > 0 && progress.done === progress.total) return 'done';
  if (progress.working > 0 || progress.done > 0) return 'working';
  return 'open';
}

/** The card with the most votes (at least one); ties go to the first in reading position. */
export function topVoted(members: readonly IdeaNote[]): IdeaNote | null {
  let best: IdeaNote | null = null;
  for (const note of members) {
    if (!note.votes.length) continue;
    if (
      !best ||
      note.votes.length > best.votes.length ||
      (note.votes.length === best.votes.length &&
        (note.y < best.y || (note.y === best.y && note.x < best.x)))
    )
      best = note;
  }
  return best;
}

/** A card's planned minutes: `meta.minutes` (a number or numeric text, ≥ 0), else the default. */
export function cardMinutes(note: IdeaNote): number {
  const raw = note.meta.minutes;
  const value =
    typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_CARD_MINUTES;
}

/** The section's planned total: every card's minutes, rounded. */
export function plannedMinutes(members: readonly IdeaNote[]): number {
  return Math.round(members.reduce((sum, note) => sum + cardMinutes(note), 0));
}

/** "25 min", "1 h", "1 h 15 min". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const rest = total % 60;
  return `${Math.floor(total / 60)} h${rest ? ` ${rest} min` : ''}`;
}

/** The timebox follows the plan (same number as the ≈ chip), between 5 and 180 minutes. */
export function timeboxMinutes(members: readonly IdeaNote[]): number {
  return clamp(plannedMinutes(members), 5, 180);
}

/** Card kinds in the frame with counts: most first, ties in reading position. */
export function kindCounts(ordered: readonly IdeaNote[]): { kind: IdeaKind; count: number }[] {
  const counts = new Map<IdeaKind, number>();
  for (const note of ordered) counts.set(note.kind, (counts.get(note.kind) ?? 0) + 1);
  return [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count);
}

function firstLine(text: string): string {
  return (
    text
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ?? ''
  );
}

/** A card's one-line name: its title, else the first line of its summary/body. */
export function cardLabel(note: IdeaNote, summarize?: Summarize): string {
  const title = note.title.trim();
  if (title) return title;
  const line = firstLine(summarize?.(note) ?? note.body);
  return line ? line.slice(0, 100) : 'Untitled card';
}

const MD_INLINE_CONTROL = /[\\`*_[\]~<>|]/g;
const MD_LINE_START_CONTROL = /^(\s*)(#+|[+-]|\d+[.)])(?=\s|$)/;
const MD_RULE_LINE = /^(\s*)([-=])(?=[-=\s]*$)/;

/** Sanitize a plain-text label onto a single escaped Markdown line. */
export function escapeIdeaMarkdownLine(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/\n+/g, ' ')
    .trim()
    .replace(MD_INLINE_CONTROL, '\\$&')
    .replace(MD_LINE_START_CONTROL, (_match, indent: string, marker: string) =>
      /^\d/.test(marker)
        ? `${indent}${marker.slice(0, -1)}\\${marker.slice(-1)}`
        : `${indent}\\${marker}`,
    )
    .replace(MD_RULE_LINE, '$1\\$2');
}

function escapeSectionDescription(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
    .map((line) =>
      line
        .replace(/[<>]/g, '\\$&')
        .replace(MD_LINE_START_CONTROL, (_match, indent: string, marker: string) =>
          /^\d/.test(marker)
            ? `${indent}${marker.slice(0, -1)}\\${marker.slice(-1)}`
            : `${indent}\\${marker}`,
        )
        .replace(MD_RULE_LINE, '$1\\$2'),
    )
    .join('\n');
}

type SectionText = Pick<IdeaSection, 'title'> & Partial<Pick<IdeaSection, 'label' | 'description'>>;

/** The section as a Markdown checklist, cards in the given order, after its phase and description. */
export function sectionMarkdown(
  section: SectionText,
  ordered: readonly IdeaNote[],
  summarize?: Summarize,
): string {
  const heading = escapeIdeaMarkdownLine(section.title) || 'Untitled section';
  const lines = [`## ${heading}`];
  const label = escapeIdeaMarkdownLine(section.label ?? '');
  const description = escapeSectionDescription(section.description ?? '');
  if (label) lines.push('', `**Phase:** ${label}`);
  if (description) lines.push('', description);
  const progress = sectionProgress(ordered);
  if (!progress.total) {
    lines.push('', '_No cards yet._');
    return lines.join('\n');
  }
  lines.push(
    '',
    `_${progress.done}/${progress.total} done${progress.working ? ` · ${progress.working} in progress` : ''}${
      label || description ? ` · ≈ ${formatMinutes(plannedMinutes(ordered))}` : ''
    }_`,
    '',
  );
  for (const note of ordered) {
    const facts = [
      note.kind === 'idea' ? '' : note.kind === 'whiteboard' ? 'sketch' : note.kind,
      note.status === 'working' ? 'in progress' : '',
      note.votes.length ? `${note.votes.length} ${note.votes.length === 1 ? 'vote' : 'votes'}` : '',
      note.assignee ? `@${escapeIdeaMarkdownLine(note.assignee)}` : '',
      ...note.tags.map((tag) => `#${escapeIdeaMarkdownLine(tag)}`),
    ].filter(Boolean);
    const rawTitle = cardLabel(note, summarize);
    const title = escapeIdeaMarkdownLine(rawTitle) || 'Untitled card';
    lines.push(
      `- [${note.status === 'done' ? 'x' : ' '}] **${title}**${facts.length ? ` (${facts.join(' · ')})` : ''}`,
    );
    const detail = firstLine(summarize?.(note) ?? note.body);
    if (detail && detail !== rawTitle)
      lines.push(`  ${escapeIdeaMarkdownLine(detail.slice(0, 200))}`);
  }
  return lines.join('\n');
}

const sectionName = (section: Pick<IdeaSection, 'title'>) => section.title.trim() || 'Section';

/** One agenda item per card (capped), prefixed with the section name. */
export function agendaIntents(
  section: Pick<IdeaSection, 'title'>,
  ordered: readonly IdeaNote[],
  summarize?: Summarize,
  cap = SECTION_SEND_CAP,
): BoardToolkitIntent[] {
  return ordered.slice(0, cap).map((note) => ({
    type: 'note',
    list: 'agenda',
    text: `${sectionName(section)}: ${cardLabel(note, summarize)}`,
  }));
}

/**
 * One retro card per card (capped). The phase tag, else the title, picks the
 * retro column ("Went well", "To improve"…); the bridge falls back to the
 * first column.
 */
export function retroIntents(
  section: Pick<IdeaSection, 'title'> & Partial<Pick<IdeaSection, 'label'>>,
  ordered: readonly IdeaNote[],
  summarize?: Summarize,
  cap = SECTION_SEND_CAP,
): BoardToolkitIntent[] {
  const column = section.label?.trim() || section.title.trim() || undefined;
  return ordered.slice(0, cap).map((note) => ({
    type: 'retro-card',
    text: cardLabel(note, summarize),
    column,
  }));
}

/** "Which one?" poll over the cards' names; null with fewer than two distinct names. */
export function pickPollIntent(
  section: Pick<IdeaSection, 'title'>,
  ordered: readonly IdeaNote[],
  summarize?: Summarize,
): BoardToolkitIntent | null {
  const options = [
    ...new Set(ordered.map((note) => cardLabel(note, summarize).slice(0, 60))),
  ].slice(0, 10);
  if (options.length < 2) return null;
  return {
    type: 'poll',
    kind: 'custom',
    question: `${sectionName(section)}: which one should we pick?`,
    options,
  };
}

export function timeboxIntent(
  section: Pick<IdeaSection, 'title'>,
  members: readonly IdeaNote[],
): BoardToolkitIntent {
  return {
    type: 'timebox',
    name: sectionName(section),
    minutes: timeboxMinutes(members),
    start: true,
  };
}

/* ---- description: plain text with **bold** and `code` ---- */

export interface DescriptionToken {
  type: 'text' | 'bold' | 'code';
  text: string;
}

const DESCRIPTION_MARKS = /`([^`\n]+)`|\*\*([^\n]+?)\*\*/g;

/** Split a description into text, bold and code runs (no HTML, so no injection). */
export function descriptionTokens(text: string): DescriptionToken[] {
  const tokens: DescriptionToken[] = [];
  let last = 0;
  for (const match of text.matchAll(DESCRIPTION_MARKS)) {
    const start = match.index;
    if (start > last) tokens.push({ type: 'text', text: text.slice(last, start) });
    if (match[1] !== undefined) tokens.push({ type: 'code', text: match[1] });
    else tokens.push({ type: 'bold', text: match[2] ?? '' });
    last = start + match[0].length;
  }
  if (last < text.length) tokens.push({ type: 'text', text: text.slice(last) });
  return tokens;
}

/* ---- phase presets ---- */

export interface SectionPhase {
  label: string;
  color: IdeaColor;
  description: string;
}

export interface SectionPhaseSet {
  id: 'interview' | 'workflow' | 'retro' | 'study';
  label: string;
  phases: readonly SectionPhase[];
}

export const SECTION_PHASE_SETS: readonly SectionPhaseSet[] = [
  {
    id: 'interview',
    label: 'Interview',
    phases: [
      {
        label: 'Warm-up',
        color: 'sun',
        description: 'Introductions, the format of the session and one easy question to settle in.',
      },
      {
        label: 'Coding',
        color: 'sky',
        description:
          'Clarify the problem, plan out loud, write the `code`, then test it on examples.',
      },
      {
        label: 'System design',
        color: 'lavender',
        description: 'Requirements, a **high-level design**, then deep dives into the trade-offs.',
      },
      {
        label: 'Behavioral',
        color: 'rose',
        description: 'Stories told as **STAR**: situation, task, action and result.',
      },
      {
        label: 'Wrap-up',
        color: 'mint',
        description: 'Questions from the candidate, next steps and a short recap.',
      },
    ],
  },
  {
    id: 'workflow',
    label: 'Workflow',
    phases: [
      {
        label: 'Input data',
        color: 'sky',
        description: 'Where the data comes from: sources, tables and the fields we need.',
      },
      {
        label: 'Preparation',
        color: 'amber',
        description: 'Clean, join and filter the inputs so the analysis can trust them.',
      },
      {
        label: 'Analysis',
        color: 'lavender',
        description: 'The core logic: compute, compare and find the pattern.',
      },
      {
        label: 'Output',
        color: 'mint',
        description: 'What we publish: the result, its format and who receives it.',
      },
    ],
  },
  {
    id: 'retro',
    label: 'Retro',
    phases: [
      {
        label: 'Went well',
        color: 'mint',
        description: 'What helped this cycle and should keep happening.',
      },
      {
        label: 'To improve',
        color: 'rose',
        description: 'What slowed us down, described without blame.',
      },
      {
        label: 'Actions',
        color: 'sky',
        description: 'Concrete next steps, each with an **owner**.',
      },
    ],
  },
  {
    id: 'study',
    label: 'Study',
    phases: [
      {
        label: 'Learn',
        color: 'sky',
        description: 'Read and watch: the idea, its rules and one worked example.',
      },
      {
        label: 'Practice',
        color: 'amber',
        description: 'Solve problems on your own and note where you got stuck.',
      },
      {
        label: 'Review',
        color: 'mint',
        description: 'Recall without notes, fix the mistakes and plan the next pass.',
      },
    ],
  },
];

/** The write a phase preset makes: tag and colour, plus its description when the frame has none. */
export function phaseChange(
  section: Pick<IdeaSection, 'description'>,
  phase: SectionPhase,
): Partial<Pick<IdeaSection, 'label' | 'color' | 'description'>> {
  return {
    label: phase.label,
    color: phase.color,
    ...(section.description.trim() ? {} : { description: phase.description }),
  };
}

/* ---- duplicate and focus ---- */

/** Gap between a frame and its duplicate. */
export const SECTION_DUPLICATE_GAP = 60;

function overlaps(a: SectionRect, b: SectionRect, margin: number): boolean {
  return (
    a.x < b.x + b.width + margin &&
    a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin &&
    a.y + a.height + margin > b.y
  );
}

/**
 * Where a copy of `section` goes: to its right, else below it, else further
 * right along the row, whichever first misses every other frame.
 */
export function duplicatePlacement(
  section: SectionRect,
  others: readonly SectionRect[],
  gap = SECTION_DUPLICATE_GAP,
): { x: number; y: number } {
  const stepX = section.width + gap;
  const candidates = [
    { x: section.x + stepX, y: section.y },
    { x: section.x, y: section.y + section.height + gap },
    ...Array.from({ length: 10 }, (_, index) => ({
      x: section.x + stepX * (index + 2),
      y: section.y,
    })),
  ];
  const free = candidates.find(
    (point) =>
      !others.some((other) =>
        overlaps({ ...point, width: section.width, height: section.height }, other, gap / 2),
      ),
  );
  return free ?? candidates[0]!;
}

/** "Retro (copy)", within the title limit. */
export function copyTitle(title: string): string {
  return `${title.trim() || 'Untitled section'} (copy)`.slice(0, 100);
}

/** Links whose both ends are copied cards, re-pointed at the copies, with style and label. */
export function internalLinks(
  links: readonly IdeaLink[],
  copies: ReadonlyMap<string, string>,
): { source: string; target: string; style: IdeaLinkStyle; label: string }[] {
  return links.flatMap((link) => {
    const source = copies.get(link.source);
    const target = copies.get(link.target);
    if (!source || !target) return [];
    const { path, color, dash, marker, animated, weight, relation } = link;
    return [
      {
        source,
        target,
        style: { path, color, dash, marker, animated, weight, relation },
        label: link.label,
      },
    ];
  });
}

/**
 * Focus a frame: fold every other open one (and unfold this one). When the
 * others are already folded, unfold them instead. Null when there are none.
 */
export function focusPlan(
  sections: readonly Pick<IdeaSection, 'id' | 'collapsed'>[],
  id: string,
): { mode: 'fold' | 'unfold'; changes: { id: string; collapsed: boolean }[] } | null {
  const self = sections.find((item) => item.id === id);
  const others = sections.filter((item) => item.id !== id);
  if (!others.length) return null;
  const open = others.filter((item) => !item.collapsed);
  if (open.length)
    return {
      mode: 'fold',
      changes: [
        ...open.map((item) => ({ id: item.id, collapsed: true })),
        ...(self?.collapsed ? [{ id, collapsed: false }] : []),
      ],
    };
  return { mode: 'unfold', changes: others.map((item) => ({ id: item.id, collapsed: false })) };
}
