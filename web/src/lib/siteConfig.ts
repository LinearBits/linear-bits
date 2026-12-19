import { hostsLearnPadOnThisOrigin, publicAppUrl } from '@linearbits/shared/api/config';
import type {
  JobsBoardSort,
  JobsBoardView,
  SiteAnnouncement,
  SiteAnnouncementTone,
  SiteConfig,
} from '@linearbits/shared/api/usersApi';
import {
  DEFAULT_CHROME_EXTENSION_STORE_URL,
  EXTENSION_STORE_KEYS,
  trustedStoreHref,
  type ExtensionStoreKey,
} from './integrations/extensionStores';
import { FREE_PRACTICE_ITEM_IDS } from './freePracticeContract';
import {
  DEFAULT_FEATURE_FLAGS,
  featureFlagDecision,
  isFeatureFlagEnabled,
  type FeatureFlagDecision,
  type FeatureFlagEvaluationOptions,
  type FeatureFlagKey,
} from './featureFlags';

export { DEFAULT_FEATURE_FLAGS } from './featureFlags';
export type { FeatureFlagDecision, FeatureFlagKey } from './featureFlags';

/**
 * Easy-only free access defaults for when the config API has not answered yet.
 *
 * The server remains the authority, while offline/initial renders align with
 * migration 20261214043754_easy_only_free_problems (24 Easy problems in
 * `free-practice`, all Easy problems free for guests and Free accounts).
 */
const DEFAULT_FREE_ACCESS: Required<NonNullable<SiteConfig['freeAccess']>> = {
  enabled: true,
  guestTasteCount: 24,
  itemIds: [...FREE_PRACTICE_ITEM_IDS],
  keepStarterProblems: false,
  rules: {
    difficulties: ['Easy'],
    guestPreview: true,
  },
};

export type { SiteAnnouncement, SiteAnnouncementTone };

const SITE_ANNOUNCEMENT_TONES: readonly SiteAnnouncementTone[] = ['info', 'warning', 'success'];

/** Off, and unremarkable, until an operator writes one. */
export const DEFAULT_SITE_ANNOUNCEMENT: Required<SiteAnnouncement> = {
  enabled: false,
  id: '',
  message: '',
  href: '',
  tone: 'info',
  dismissible: true,
};

/**
 * Solution languages a viewer without `extra_solutions` reads. The server is the
 * authority (it strips the rest); this default only names what a plan adds
 * while the config is in flight.
 */
export const DEFAULT_FREE_SOLUTION_LANGUAGES: readonly string[] = [
  'go',
  'python',
  'java',
  'typescript',
];

/** Lowercased, trimmed, de-duplicated language ids; the default when absent. */
export function normalizeFreeSolutionLanguages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_FREE_SOLUTION_LANGUAGES];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const id = value.trim().toLowerCase();
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * What the Library lists first until an operator saves a list: the pair-sum
 * run, hash map, then sorted two pointers, then 3Sum.
 */
export const DEFAULT_LIBRARY_PINS: readonly string[] = [
  'prep-arrays-two-sum',
  'two-sum-sorted',
  // The Sorting foundation course's 3Sum (plugin prep-sorting-3sum).
  'three-sum-core',
];

export const MAX_LIBRARY_PINS = 100;

/** Trimmed, de-duplicated item ids in operator order; the default when absent. */
export function normalizeLibraryPins(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_LIBRARY_PINS];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const id = value.trim();
    if (id && !out.includes(id)) out.push(id);
    if (out.length >= MAX_LIBRARY_PINS) break;
  }
  return out;
}

const JOBS_BOARD_VIEWS: readonly JobsBoardView[] = ['list', 'grid'];

export const JOBS_BOARD_SORTS: readonly JobsBoardSort[] = [
  'fresh',
  'relevance',
  'posted',
  'salary',
  'ghost',
  'company',
];

/**
 * The 13 role categories the Jobs board files postings under. `src/lib` may not
 * import the sealed Jobs module, so the ids are named here in the order
 * `../linear-job/web/apps/jobs/shell/jobs/data/roleTaxonomy.ts` and
 * `lib/jobsPlatform/roleVocabulary.ts` use; `siteConfig.test.ts` pins them together, and
 * the server validates against the categories linear-job registers through
 * `shared/jobcontract` (`../linear-job/backend/internal/roles`).
 */
export const JOBS_ROLE_CATEGORY_IDS = [
  'software',
  'frontend',
  'backend',
  'fullstack',
  'mobile',
  'data',
  'ai',
  'devops',
  'security',
  'qa',
  'it_ops',
  'architect',
  'leadership',
] as const;

/** The Jobs block with every field present. */
export type ResolvedJobsSiteConfig = {
  /** A trusted listing URL per store, or `''` when that store has none. */
  extensionStores: Record<ExtensionStoreKey, string>;
  defaultView: JobsBoardView;
  defaultSort: JobsBoardSort;
  /** Role-category ids for the Home "Browse" chips, in operator order; `[]` shows all. */
  featuredRoles: string[];
};

/**
 * What Jobs runs on until an operator saves the section. Read-only by
 * convention: `normalizeJobsSiteConfig` hands every caller its own copy.
 */
export const DEFAULT_JOBS_SITE_CONFIG: Readonly<ResolvedJobsSiteConfig> = {
  extensionStores: {
    chrome: '',
    edge: '',
    firefox: '',
    safari: '',
  },
  defaultView: 'list',
  defaultSort: 'fresh',
  featuredRoles: [],
};

function isJobsRoleCategoryId(value: unknown): boolean {
  return typeof value === 'string' && (JOBS_ROLE_CATEGORY_IDS as readonly string[]).includes(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function publicOriginHostname(publicOrigin: string): string {
  try {
    return new URL(publicOrigin).hostname;
  } catch {
    return '';
  }
}

/**
 * The Jobs block with every field present. Anything the client cannot use — a
 * listing off its store's marketplace host or not https, an unknown view or
 * sort, an unknown or repeated role id — falls back to its default, so a bad
 * stored value can never put a broken link or an empty board in front of a
 * viewer.
 */
export function normalizeJobsSiteConfig(
  raw: unknown,
  publicOrigin = publicAppUrl(),
): ResolvedJobsSiteConfig {
  const jobs = isPlainObject(raw) ? raw : {};
  const stores = isPlainObject(jobs.extensionStores) ? jobs.extensionStores : {};
  const extensionStores = {} as Record<ExtensionStoreKey, string>;
  const defaultChromeListing = hostsLearnPadOnThisOrigin(publicOriginHostname(publicOrigin))
    ? DEFAULT_CHROME_EXTENSION_STORE_URL
    : '';
  for (const key of EXTENSION_STORE_KEYS) {
    const href = stores[key];
    extensionStores[key] =
      typeof href === 'string' && !href.trim()
        ? ''
        : (trustedStoreHref(key, href) ?? (key === 'chrome' ? defaultChromeListing : ''));
  }
  const featuredRoles: string[] = [];
  if (Array.isArray(jobs.featuredRoles)) {
    for (const value of jobs.featuredRoles) {
      if (typeof value !== 'string') continue;
      const id = value.trim();
      if (isJobsRoleCategoryId(id) && !featuredRoles.includes(id)) featuredRoles.push(id);
    }
  }
  return {
    extensionStores,
    defaultView: JOBS_BOARD_VIEWS.includes(jobs.defaultView as JobsBoardView)
      ? (jobs.defaultView as JobsBoardView)
      : DEFAULT_JOBS_SITE_CONFIG.defaultView,
    defaultSort: JOBS_BOARD_SORTS.includes(jobs.defaultSort as JobsBoardSort)
      ? (jobs.defaultSort as JobsBoardSort)
      : DEFAULT_JOBS_SITE_CONFIG.defaultSort,
    featuredRoles,
  };
}

/** Defaults when the site config API is unavailable. */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  featureFlags: { ...DEFAULT_FEATURE_FLAGS },
  homeHeroPageSlug: '',
  maintenance: { enabled: false, message: '' },
  freeAccess: { ...DEFAULT_FREE_ACCESS },
  announcement: { ...DEFAULT_SITE_ANNOUNCEMENT },
  freeSolutionLanguages: [...DEFAULT_FREE_SOLUTION_LANGUAGES],
  libraryPins: [...DEFAULT_LIBRARY_PINS],
  jobs: normalizeJobsSiteConfig(undefined),
};

function isAnnouncementTone(value: unknown): value is SiteAnnouncementTone {
  return SITE_ANNOUNCEMENT_TONES.includes(value as SiteAnnouncementTone);
}

/**
 * The announcement with every field present. An unknown tone paints as `info`
 * rather than leaving the banner unstyled: the server is the authority on the
 * words, but the client owns what it can draw.
 */
export function normalizeSiteAnnouncement(
  partial: SiteAnnouncement | null | undefined,
): Required<SiteAnnouncement> {
  const merged = { ...DEFAULT_SITE_ANNOUNCEMENT, ...(partial ?? {}) };
  return {
    enabled: Boolean(merged.enabled),
    id: typeof merged.id === 'string' ? merged.id : '',
    message: typeof merged.message === 'string' ? merged.message : '',
    href: typeof merged.href === 'string' ? merged.href : '',
    tone: isAnnouncementTone(merged.tone) ? merged.tone : 'info',
    dismissible: merged.dismissible !== false,
  };
}

/** Evaluate the registry default, build policy, and dependencies for one surface. */
export function isFeatureEnabled(
  config: SiteConfig,
  key: FeatureFlagKey,
  options?: FeatureFlagEvaluationOptions,
): boolean {
  return isFeatureFlagEnabled(config, key, options);
}

export function getFeatureDecision(
  config: SiteConfig,
  key: FeatureFlagKey,
  options?: FeatureFlagEvaluationOptions,
): FeatureFlagDecision {
  return featureFlagDecision(config, key, options);
}

export function mergeSiteConfig(partial: SiteConfig | null | undefined): SiteConfig {
  if (!partial) return DEFAULT_SITE_CONFIG;
  const merged = {
    ...DEFAULT_SITE_CONFIG,
    ...partial,
    featureFlags: {
      ...DEFAULT_SITE_CONFIG.featureFlags,
      ...(partial.featureFlags ?? {}),
    },
    maintenance: {
      ...DEFAULT_SITE_CONFIG.maintenance,
      ...(partial.maintenance ?? {}),
    },
    announcement: normalizeSiteAnnouncement(partial.announcement),
    // Each section needs its own branch: the spread above is shallow, so a
    // section the payload omits would otherwise arrive as undefined rather
    // than as its defaults.
    freeAccess: {
      ...DEFAULT_FREE_ACCESS,
      ...(partial.freeAccess ?? {}),
      // Spreading the section would drop the default when the server omits
      // `rules` but sends the rest of the block.
      rules: { ...(partial.freeAccess?.rules ?? {}) },
    },
    freeSolutionLanguages: normalizeFreeSolutionLanguages(partial.freeSolutionLanguages),
    libraryPins: normalizeLibraryPins(partial.libraryPins),
    jobs:
      partial.jobs === undefined
        ? (DEFAULT_SITE_CONFIG.jobs ?? normalizeJobsSiteConfig(undefined))
        : normalizeJobsSiteConfig(partial.jobs),
  };
  return merged;
}
