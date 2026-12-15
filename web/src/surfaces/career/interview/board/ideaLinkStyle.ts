import type { IdeaLink, IdeaLinkRelation, IdeaLinkStyle } from './ideaBoardDocument';

/** What each relation means on the board, and the one-click style it stamps on a link. */
export interface IdeaLinkRelationMeta {
  /** Toolbar button text. */
  label: string;
  /** Lower-case phrase shown on the link when it has no label of its own. */
  word: string;
  /** Tooltip for the toolbar button. */
  hint: string;
  /** Style written in one `onStyle` call when the relation is picked. */
  preset: Partial<IdeaLinkStyle>;
}

/**
 * Relation presets. The link palette has no semantic good/bad entries, so the
 * palette's green (mint) and pink (rose) stand in for them; `blocks` also draws
 * a tee instead of an arrowhead. Weight badges use the real --good/--bad tokens.
 */
export const IDEA_LINK_RELATION_META: Record<IdeaLinkRelation, IdeaLinkRelationMeta> = {
  none: {
    label: 'None',
    word: '',
    hint: 'No relation: keep the current style',
    preset: { relation: 'none' },
  },
  leads: {
    label: 'Leads',
    word: 'leads to',
    hint: 'Leads to: accent, marching dots, arrow',
    preset: { relation: 'leads', color: 'accent', dash: 'dotted', marker: 'end', animated: true },
  },
  supports: {
    label: 'Supports',
    word: 'supports',
    hint: 'Supports: green, solid, arrow',
    preset: { relation: 'supports', color: 'mint', dash: 'solid', marker: 'end', animated: false },
  },
  blocks: {
    label: 'Blocks',
    word: 'blocks',
    hint: 'Blocks: red, dashed, tee end',
    preset: { relation: 'blocks', color: 'rose', dash: 'dashed', marker: 'end', animated: false },
  },
  answers: {
    label: 'Answers',
    word: 'answers',
    hint: 'Answers: blue, solid, arrow',
    preset: { relation: 'answers', color: 'sky', dash: 'solid', marker: 'end', animated: false },
  },
  depends: {
    label: 'Depends',
    word: 'depends on',
    hint: 'Depends on: ink, dashed, arrow',
    preset: { relation: 'depends', color: 'ink', dash: 'dashed', marker: 'end', animated: false },
  },
  recurse: {
    label: 'Recurse',
    word: 'recurses on',
    hint: 'Recurses on: lavender, animated dashed, arrow',
    preset: {
      relation: 'recurse',
      color: 'lavender',
      dash: 'dashed',
      marker: 'end',
      animated: true,
    },
  },
  branch: {
    label: 'Branch',
    word: 'branches if',
    hint: 'Branches if: amber, solid, arrow',
    preset: { relation: 'branch', color: 'amber', dash: 'solid', marker: 'end', animated: false },
  },
  memoize: {
    label: 'Memoize',
    word: 'memoizes',
    hint: 'Memoizes: mint, dotted, arrow',
    preset: { relation: 'memoize', color: 'mint', dash: 'dotted', marker: 'end', animated: true },
  },
};

export function relationPreset(relation: IdeaLinkRelation): Partial<IdeaLinkStyle> {
  return { ...IDEA_LINK_RELATION_META[relation].preset };
}

export const relationWord = (relation: IdeaLinkRelation): string =>
  IDEA_LINK_RELATION_META[relation].word;

/** Slider step for the weight editor. */
export const WEIGHT_STEP = 0.05;
/** |weight| below this reads as "no correlation" and gets the neutral tone. */
const WEIGHT_NEUTRAL_BAND = 0.05;

/** Clamp to −1…1 and round to 3 dp, mirroring the document; non-numbers clear the weight. */
export function clampWeight(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value.trim() === '' ? NaN : value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const rounded = Math.round(Math.max(-1, Math.min(1, n)) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Snap a slider value to the step grid without float noise (0.15000000000000002 → 0.15). */
export function snapWeight(value: number, step = WEIGHT_STEP): number {
  const snapped = Math.round(Math.max(-1, Math.min(1, value)) / step) * step;
  return clampWeight(snapped) ?? 0;
}

/** `+0.82`, `−0.644`, `+1.00`, `0.00` — signed, at least two decimals, typographic minus. */
export function formatWeight(weight: number): string {
  const w = clampWeight(weight) ?? 0;
  const abs = Math.abs(w);
  if (abs < 0.0005) return '0.00';
  let digits = abs.toFixed(3);
  if (digits.endsWith('0')) digits = digits.slice(0, -1);
  return `${w > 0 ? '+' : '−'}${digits}`;
}

export type IdeaLinkWeightTone = 'positive' | 'negative' | 'neutral';

export function weightTone(weight: number): IdeaLinkWeightTone {
  if (!Number.isFinite(weight) || Math.abs(weight) < WEIGHT_NEUTRAL_BAND) return 'neutral';
  return weight > 0 ? 'positive' : 'negative';
}

/** 0…1 strength used for badge intensity. */
export const weightMagnitude = (weight: number | null): number =>
  weight === null || !Number.isFinite(weight) ? 0 : Math.min(1, Math.abs(weight));

/** Extra stroke width (px) for a weighted link: subtle, at most +1.5px. */
export const weightStrokeBoost = (weight: number | null): number =>
  Math.round(weightMagnitude(weight) * 1.5 * 100) / 100;

const cardName = (titleOf: ((noteId: string) => string) | undefined, id: string) =>
  titleOf?.(id)?.trim() || 'Untitled card';

/** "A → B" when card titles are known, otherwise null. */
export function linkEndsName(
  link: Pick<IdeaLink, 'source' | 'target'>,
  titleOf?: (noteId: string) => string,
): string | null {
  if (!titleOf) return null;
  return `${cardName(titleOf, link.source)} → ${cardName(titleOf, link.target)}`;
}

/** Text drawn on the link: its own label, or the relation phrase when it has none. */
export const linkChipText = (link: Pick<IdeaLink, 'label' | 'relation'>): string =>
  link.label.trim() || relationWord(link.relation);

/** Native tooltip: "Source → Target · “label” · supports · +0.82". */
export function linkTooltip(
  link: Pick<IdeaLink, 'source' | 'target' | 'label' | 'relation' | 'weight'>,
  titleOf?: (noteId: string) => string,
): string {
  const parts = [linkEndsName(link, titleOf) ?? 'Connection'];
  if (link.label.trim()) parts.push(`“${link.label.trim()}”`);
  if (link.relation !== 'none') parts.push(relationWord(link.relation));
  if (link.weight !== null) parts.push(formatWeight(link.weight));
  return parts.join(' · ');
}

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
]);

/** Keys typed into text-like fields belong to the field, not to toolbar shortcuts. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const element = target as HTMLElement;
  if (element.isContentEditable) return true;
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true;
  if (element.tagName !== 'INPUT') return false;
  const type = (element as HTMLInputElement).type;
  return !NON_TEXT_INPUT_TYPES.has(type);
}
