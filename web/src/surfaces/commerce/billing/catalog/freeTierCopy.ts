import { useMemo } from 'react';
import { useLiveCatalog } from '@/content/catalogStore';
import {
  FREE_PROBLEM_COUNT_FALLBACK,
  LIBRARY_PROBLEM_COUNT_FALLBACK,
  freeProblemCount,
} from '@/shell/config/siteStats';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import { freeTierCourseTitles, joinPhrases } from '@/hooks/useFreeTierPolicy';
import {
  describeAllowance,
  runsAndTracesPhrase,
  useRunAllowances,
  type PlanAllowance,
} from '@/surfaces/commerce/billing/catalog/planAllowances';

/** Shared purchase-decision copy for the versioned Free access contract. */
export interface FreeTierCopy {
  readLead: string;
  /** Plan-card lead line for the free plan. */
  freeLead: string;
  /** Free plan blurb on the cards and the pricing page. */
  freeBlurb: string;
  /** Pro plan blurb. */
  proBlurb: string;
  /** Answer to "which problems are free?". */
  faqAnswer: string;
  /** Landing / pricing hero sentence about what the tiers divide. */
  heroLede: string;
  /** Closing CTA paragraph. */
  ctaLede: string;
  /** Profile sign-in gate lede. */
  profileLede: string;
  /** Landing "rest of the toolbox" band lede. */
  toolboxLede: string;
  /** Where Free keeps learning (this browser) and what a free account keeps. */
  keepsLine: string;
}

/**
 * Where a learner's work lives without Pro (migration
 * 20261122070000_saved_learning_requires_pro): learning stays in this browser
 * for guests and free accounts alike; the account itself keeps bookmarks and
 * tags.
 */
export function freeTierKeepsLine(): string {
  return 'Your progress stays in this browser. A free account keeps your bookmarks and tags.';
}

const HOSTED_RUNS = ['hosted run', 'hosted runs'] as const;

/**
 * Free-tier copy. Run and trace allowances come from the billing catalog
 * (Usage limits); a null or zero allowance states the plan without a number
 * rather than repeating a figure the operator may have changed. The library
 * size is the caller's live `useSiteStats().problemCount` (this module sits
 * under siteStats, so it cannot read it); without one the copy names no number.
 *
 * The free catalog count remains useful for installations with custom content access.
 */
export function buildFreeTierCopy(
  freeCount: number = FREE_PROBLEM_COUNT_FALLBACK,
  proRuns: PlanAllowance | null = null,
  proTraces: PlanAllowance | null = null,
  problemCount: number | null = null,
  freeRuns: PlanAllowance | null = null,
): FreeTierCopy {
  const totalProblems = problemCount ?? LIBRARY_PROBLEM_COUNT_FALLBACK;
  const full = freeCount >= totalProblems;
  const library = full
    ? 'The full problem library'
    : freeCount > 0
      ? `${freeCount} free Easy problems`
      : 'Free Easy problems';
  const phrase = runsAndTracesPhrase(proRuns, proTraces);
  const freeTaste =
    freeRuns && freeRuns.limit !== 0 ? describeAllowance(freeRuns, HOSTED_RUNS) : null;
  const lead = `${library} with lessons and Memory Rooms`;
  const hosted = phrase
    ? `${phrase}, verified submissions`
    : 'hosted code execution and verified submissions';
  const proProblemUnlock = full ? '' : 'opens every Medium and Hard problem, ';
  const proBlurb = `Pro ${proProblemUnlock}saves your progress, notes, and plans to your account on every device. You also get Go, Java, and TypeScript solutions, Game Dojos, curated practice plans, timed assessments, printable study packs, ${hosted}, AI coaching and solution review, Mid & Senior company loops, Depth Rooms, more live Canvas boards, and AI Apply in Linear Jobs.`;
  const keepsLine = freeTierKeepsLine();
  return {
    readLead: lead,
    freeLead: lead,
    freeBlurb: `${lead}, Python reference solutions, Doodles, Code Insights, Similarity, and practice saved in this browser, with ${
      freeTaste ? `${freeTaste} and ` : ''
    }one live Canvas board.`,
    proBlurb,
    faqAnswer: full
      ? `Open the full problem library, Python reference solutions, lessons, and Memory Rooms free with an account, or explore Easy problems and the Free Practice set without signing in. ${keepsLine} Free also includes ${
          freeTaste ? `${freeTaste}, ` : ''
        }one live Canvas board, job search, and application tracking.`
      : `Browse ${library.charAt(0).toLowerCase()}${library.slice(1)}, lessons, and Memory Rooms without an account. You can also preview Medium and Hard problem statements. ${keepsLine} Free also includes ${
          freeTaste ? `${freeTaste}, ` : ''
        }one live Canvas board, job search, and application tracking.`,
    heroLede: `${lead}. ${proBlurb}`,
    ctaLede: full
      ? 'Start learning with the full problem library, Python reference solutions, lessons, Memory Rooms, and recall practice.'
      : 'Start learning with free Easy problems, lessons, Memory Rooms, and recall practice.',
    profileLede: full
      ? 'Sign in free to open every problem and keep your bookmarks and tags. Pro saves your progress, notes, and plans to your account on every device.'
      : 'Sign in free to keep your bookmarks and tags. Pro opens Medium and Hard problems and saves your progress, notes, and plans to your account on every device.',
    toolboxLede: `${lead}. ${proBlurb}`,
    keepsLine,
  };
}

/** Build-time copy: it cannot read the catalog, so it names no quota. */
const FREE_ACCESS: FreeTierCopy = buildFreeTierCopy(FREE_PROBLEM_COUNT_FALLBACK, null, null);

/**
 * What the published category rules free, resolved for copy: difficulties in
 * ladder order and chapter TITLES (never ids — "the prep-design chapter is
 * free" is worse than not naming it).
 */
export interface FreeTierCategories {
  difficulties: readonly string[];
  courseTitles: readonly string[];
}

/** Noun phrase naming what the rules free, e.g. "every Easy problem in every
 * chapter and the whole System Design chapter". */
export function categoryPhrase(categories: FreeTierCategories): string {
  const parts: string[] = [];
  if (categories.difficulties.length) {
    parts.push(`every ${joinPhrases(categories.difficulties)} problem in every chapter`);
  }
  if (categories.courseTitles.length) {
    parts.push(
      `the whole ${joinPhrases(categories.courseTitles)} ${
        categories.courseTitles.length > 1 ? 'chapters' : 'chapter'
      }`,
    );
  }
  return joinPhrases(parts);
}

export function freeTierCopy(
  _freeSetEnabled?: boolean,
  _categories?: FreeTierCategories,
): FreeTierCopy {
  return FREE_ACCESS;
}

const LADDER = ['Easy', 'Medium', 'Hard'];

/**
 * Live free-tier copy — the hook every purchase-decision surface should use.
 *
 * It reads the published policy and resolves chapter ids against the live
 * catalog. A chapter the catalog cannot name is dropped from the sentence
 * rather than printed as an id.
 */
export function useFreeTierCategories(): FreeTierCategories {
  const freeSet = useFreeSetConfig();
  const catalog = useLiveCatalog();
  const rules = freeSet.rules;
  // Memoized because callers key memos off this object: a fresh one per render
  // turns every consumer's dependency array into a no-op.
  return useMemo(() => {
    const seen = new Set((rules?.difficulties ?? []).map((value) => value.trim().toLowerCase()));
    return {
      difficulties: LADDER.filter((level) => seen.has(level.toLowerCase())),
      courseTitles: freeTierCourseTitles(rules, (id) => catalog.getCourse(id)?.title),
    };
  }, [rules, catalog]);
}

function useFreeProblemCount(): number {
  const catalog = useLiveCatalog();
  return useMemo(() => freeProblemCount(catalog), [catalog]);
}

/**
 * @param problemCount the caller's `useSiteStats().problemCount`, so Pro copy
 *   names the live library size; omitted, it names no number.
 */
export function useFreeTierCopy(problemCount?: number): FreeTierCopy {
  const freeCount = useFreeProblemCount();
  const allowances = useRunAllowances();
  return useMemo(
    () =>
      buildFreeTierCopy(
        freeCount,
        allowances.paidRuns,
        allowances.paidTraces,
        problemCount ?? null,
        allowances.freeRuns,
      ),
    [freeCount, allowances.paidRuns, allowances.paidTraces, problemCount, allowances.freeRuns],
  );
}

export { FREE_PROBLEM_COUNT_FALLBACK, freeProblemCount };
