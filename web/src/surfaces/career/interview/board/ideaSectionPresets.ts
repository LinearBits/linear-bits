import type { IdeaColor, IdeaLink, IdeaLinkStyle, IdeaSection } from './ideaBoardDocument';

export interface SectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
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
