import { getProblemCompanyEvidence } from '@/content/companyInterviews';
import { PLUGIN_META_SUMMARY } from '@/core/pluginMetaSummary';
import type { Item } from '@/content/types';
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { LearningItemState } from '@/store/study';
import type { LearningStateStatus } from '@/domain/learn/completion';
import { kindLabel } from './studioTableCells';

export const LIBRARY_HOVER_DELAY_MS = 160;

const STATUS_HELP: Readonly<Record<LearningStateStatus, string>> = {
  'not-started': 'New — not opened yet',
  'in-progress': 'Started — not solved yet',
  completed: 'Solved',
  mastered: 'Mastered',
};

export function libraryItemBlurb(item: Item): string {
  const text =
    item.gist?.trim() || item.summary?.trim() || item.learningObjectives[0]?.trim() || '';
  return text;
}

/** The problem's pattern from the boot-safe plugin summary, e.g. "Two pointers". */
export function libraryPatternLabel(item: Pick<Item, 'pluginId'>): string | null {
  const id = item.pluginId?.trim().toLowerCase();
  if (!id || !hasOwn(PLUGIN_META_SUMMARY, id)) return null;
  return PLUGIN_META_SUMMARY[id]?.p?.trim() || null;
}

function samePhrase(left: string, right: string): boolean {
  return left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase();
}

/**
 * Second line under a row title: pattern first, then the one-line gist. Many
 * interview-prep summaries ARE the pattern name, so that line shows it once.
 */
export function librarySubline(item: Item): string {
  const pattern = libraryPatternLabel(item);
  const blurb = libraryItemBlurb(item);
  if (!pattern) return blurb;
  if (!blurb || samePhrase(blurb, pattern)) return pattern;
  return `${pattern} · ${blurb}`;
}

export function libraryStatusHelp(status: LearningStateStatus): string {
  return STATUS_HELP[status] ?? STATUS_HELP['not-started'];
}

export function libraryMinutesLabel(minutes: number | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  return minutes === 1 ? '1 min' : `${minutes} min`;
}

function libraryCompanyNames(item: Item, limit = 4): string[] {
  return getProblemCompanyEvidence(item)
    .map((group) => group.company.shortName || group.company.name)
    .filter(Boolean)
    .slice(0, limit);
}

const companyIdsByItem = new WeakMap<Item, readonly string[]>();

/** Interview companies with evidence for this item — the Company filter's key. */
export function libraryCompanyIds(item: Item): readonly string[] {
  let ids = companyIdsByItem.get(item);
  if (!ids) {
    ids = getProblemCompanyEvidence(item).map((group) => group.company.id);
    companyIdsByItem.set(item, ids);
  }
  return ids;
}

export function libraryPreviewMeta(
  item: Item,
  topic: string,
  state: LearningItemState,
): { title: string; blurb: string; facts: string[] } {
  const blurb = libraryItemBlurb(item);
  const pattern = libraryPatternLabel(item);
  const facts = [
    kindLabel(item.kind),
    item.difficulty,
    topic !== '—' ? topic : null,
    pattern && !samePhrase(pattern, blurb) ? pattern : null,
    libraryMinutesLabel(item.estimatedMinutes),
    libraryStatusHelp(state.status),
    ...libraryCompanyNames(item, 3),
  ].filter((value): value is string => Boolean(value));
  return {
    title: item.title,
    blurb,
    facts,
  };
}

export { kindLabel };
