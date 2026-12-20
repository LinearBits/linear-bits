import { useCallback, useMemo } from 'react';
import {
  hasFreeRules,
  isProOnlyProblem,
  isRuleFree,
  type CatalogFreeRules,
} from '@/content/catalogLock';
import type { Item } from '@/content/types';
import { useFreeSetConfig } from './useFreeSetConfig';

export interface FreeTierHighlight {
  enabled: boolean;
  showBadges: boolean;
  /** Difficulties free in every chapter, in ladder order. */
  difficulties: readonly string[];
  /** Chapters free whole. */
  courseIds: readonly string[];
  /**
   * Display titles for {@link courseIds}, in the same order, with any chapter
   * that cannot be named dropped. Callers rendering chips want this; callers
   * matching items want `courseIds`.
   */
  courseTitles: readonly string[];
  /** Whether a specific catalog item is free under the rules. */
  isFree: (
    item: Pick<Item, 'kind' | 'courseId' | 'difficulty'> &
      Partial<Pick<Item, 'id' | 'pluginId' | 'unlock' | 'accessTier'>>,
  ) => boolean;
  summary: string;
}

const LADDER = ['Easy', 'Medium', 'Hard'];

/**
 * Default chapter-title lookup. Hoisted to module scope on purpose: an inline
 * `() => undefined` default is a NEW function on every call, which lands in the
 * memo dependency list below and makes the hook return a fresh object each
 * render — quietly defeating every consumer's memo.
 */
const NO_COURSE_TITLE = (): string | undefined => undefined;

function orderDifficulties(values: readonly string[]): string[] {
  const seen = new Set(values.map((value) => value.trim().toLowerCase()));
  return LADDER.filter((level) => seen.has(level.toLowerCase()));
}

/** "A, B and C" — the shape a sentence needs, not a comma-joined list. */
export function joinPhrases(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * Display titles for the chapters the rules free, in authored order.
 *
 * Server-published titles win: the pricing and landing surfaces render before
 * (or without) a catalog, so the lookup would come back empty there. A chapter
 * neither source can name is dropped rather than shown as an id — "prep-design
 * is free" is worse than not mentioning it.
 */
export function freeTierCourseTitles(
  rules: CatalogFreeRules | undefined,
  courseTitle: (courseId: string) => string | undefined,
): string[] {
  return (rules?.courseIds ?? [])
    .map((id) => rules?.courseTitles?.[id] ?? courseTitle(id))
    .filter((title): title is string => Boolean(title));
}

/**
 * Sentence describing the rules — the carve-out that costs NO token, on top of
 * the allowance every account gets. Chapter ids are resolved to titles by the
 * caller-supplied lookup so this stays pure and testable; an unresolved id is
 * dropped rather than printed raw — "the prep-design chapter is free" is worse
 * than not mentioning it.
 */
export function freeTierSummary(
  rules: CatalogFreeRules | undefined,
  courseTitle: (courseId: string) => string | undefined,
): string {
  if (!hasFreeRules(rules)) return '';
  const parts: string[] = [];
  const difficulties = orderDifficulties(rules?.difficulties ?? []);
  if (difficulties.length) {
    parts.push(`every ${joinPhrases(difficulties)} problem in every chapter`);
  }
  const titles = freeTierCourseTitles(rules, courseTitle);
  if (titles.length)
    parts.push(`the whole ${joinPhrases(titles)} ${titles.length > 1 ? 'chapters' : 'chapter'}`);
  if (!parts.length) return '';
  return `${joinPhrases(parts)} — open with an account, no token spent.`;
}

/**
 * The published policy, with NO entitlement lookup.
 *
 * Split from `useFreeTierHighlight` because marketing surfaces need the
 * sentence and nothing else: making the landing page resolve entitlements to
 * decide whether to print "Easy problems are free" costs it a billing request
 * on first paint, for a string that is the same for every viewer.
 */
export function useFreeTierPolicy(
  courseTitle: (courseId: string) => string | undefined = NO_COURSE_TITLE,
): Omit<FreeTierHighlight, 'showBadges'> {
  const freeSet = useFreeSetConfig();
  const rules = freeSet.rules;
  const enabled = true;
  const coursePolicyEnabled = freeSet.enabled && hasFreeRules(rules);

  const isFree = useCallback(
    (
      item: Pick<Item, 'kind' | 'courseId' | 'difficulty'> &
        Partial<Pick<Item, 'id' | 'pluginId' | 'unlock' | 'accessTier'>>,
    ) => {
      // Readings and quizzes are never practice-gated, so "free" is only news
      // about a problem — except inside a chapter freed whole, which is how a
      // lesson-only micro-course is marked.
      if (item.kind !== 'problem') {
        return coursePolicyEnabled && isRuleFree({ courseId: item.courseId }, rules);
      }
      return !isProOnlyProblem({ ...item, id: item.id ?? '' });
    },
    [coursePolicyEnabled, rules],
  );

  return useMemo(
    () => ({
      enabled,
      difficulties: rules?.difficulties?.length ? rules.difficulties : (['Easy'] as const),
      courseIds: coursePolicyEnabled ? (rules?.courseIds ?? []) : [],
      courseTitles: coursePolicyEnabled ? freeTierCourseTitles(rules, courseTitle) : [],
      isFree,
      // No number here on purpose: the allowance is server data, and this hook
      // is the one marketing surfaces call precisely so they need no billing
      // request to print a sentence. Surfaces holding `useTokens()` print the
      // real balance instead.
      summary:
        'Open every problem, Python reference solution, lesson, topic checkpoint, and Memory Room free with an account, or explore Easy problems without signing in. Pro adds account sync, hosted runs, and AI coaching.',
    }),
    [enabled, coursePolicyEnabled, rules, isFree, courseTitle],
  );
}
