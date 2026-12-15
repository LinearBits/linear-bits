import { getInterviewCompany } from '@/content/interviewCompanies';
import type { PlanTemplate } from './planTemplates';

const COMPANY_CURRICULA = [
  {
    companyId: 'google',
    tagline: 'Explore reported questions across graphs, search, and dynamic programming.',
    itemIds: [
      'climbing-stairs',
      'prep-arrays-two-sum',
      'valid-palindrome-core',
      'subarray-sum-k-core',
      'number-of-islands',
      'imp-46-search-in-rotated-sorted-array',
      'prep-strings-group-anagrams',
      'imp-59-coin-change',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'lru-cache-core',
      'imp-29-combination-sum-ii',
      'imp-2-alien-dictionary',
    ],
  },
  {
    companyId: 'meta',
    tagline: 'Explore reported questions across trees, strings, and hash maps.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'reverse-linked-list',
      'valid-palindrome-core',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'merge-intervals-core',
      'prep-hash-maps-find-top-k-frequent-elements',
      'imp-46-search-in-rotated-sorted-array',
      'lru-cache-core',
      'prep-strings-group-anagrams',
      'imp-44-word-search',
      'imp-3-remove-invalid-parentheses',
    ],
  },
  {
    companyId: 'amazon',
    tagline: 'Explore reported questions across data structures, graphs, and intervals.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'reverse-linked-list',
      'lru-cache-core',
      'number-of-islands',
      'prep-strings-group-anagrams',
      'prep-hash-maps-find-top-k-frequent-elements',
      'prep-trees-level-order',
      'prep-intervals-meeting-rooms-ii',
      'imp-59-coin-change',
      'edit-distance',
      'imp-10-word-ladder',
    ],
  },
  {
    companyId: 'microsoft',
    tagline: 'Explore reported questions across trees, strings, and dynamic programming.',
    itemIds: [
      'reverse-linked-list',
      'climbing-stairs',
      'valid-palindrome-core',
      'prep-strings-longest-substring-with-unique',
      'prep-trees-level-order',
      'number-of-islands',
      'lru-cache-core',
      'merge-intervals-core',
      'imp-46-search-in-rotated-sorted-array',
      'subsets',
      'edit-distance',
      'imp-44-word-search',
    ],
  },
  {
    companyId: 'apple',
    tagline: 'Explore reported questions across strings, data structures, and search.',
    itemIds: [
      'reverse-linked-list',
      'validate-parentheses-core',
      'prep-arrays-two-sum',
      'prep-strings-group-anagrams',
      'lru-cache-core',
      'three-sum-core',
      'imp-46-search-in-rotated-sorted-array',
      'prep-trees-level-order',
      'number-of-islands',
      'imp-59-coin-change',
      'imp-44-word-search',
      'imp-82-regular-expression-matching',
    ],
  },
  {
    companyId: 'adobe',
    tagline: 'Explore reported questions across arrays, intervals, and dynamic programming.',
    itemIds: [
      'prep-arrays-two-sum',
      'climbing-stairs',
      'reverse-linked-list',
      'three-sum-core',
      'prep-strings-group-anagrams',
      'merge-intervals-core',
      'number-of-islands',
      'imp-46-search-in-rotated-sorted-array',
      'lru-cache-core',
      'prep-trees-level-order',
      'edit-distance',
      'imp-29-combination-sum-ii',
    ],
  },
  {
    companyId: 'bloomberg',
    tagline: 'Explore reported questions across data structures, trees, and hash maps.',
    itemIds: [
      'validate-parentheses-core',
      'reverse-linked-list',
      'prep-arrays-two-sum',
      'lru-cache-core',
      'prep-trees-level-order',
      'prep-strings-group-anagrams',
      'merge-intervals-core',
      'imp-46-search-in-rotated-sorted-array',
      'prep-hash-maps-find-top-k-frequent-elements',
      'number-of-islands',
      'edit-distance',
      'imp-3-remove-invalid-parentheses',
    ],
  },
  {
    companyId: 'uber',
    tagline: 'Explore reported questions across graphs, intervals, and search.',
    itemIds: [
      'prep-arrays-two-sum',
      'reverse-linked-list',
      'climbing-stairs',
      'number-of-islands',
      'prep-intervals-meeting-rooms-ii',
      'lru-cache-core',
      'prep-strings-group-anagrams',
      'imp-46-search-in-rotated-sorted-array',
      'three-sum-core',
      'prep-hash-maps-find-top-k-frequent-elements',
      'imp-44-word-search',
      'imp-10-word-ladder',
    ],
  },
  {
    companyId: 'airbnb',
    tagline: 'Explore reported questions across data structures, graphs, and backtracking.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'prep-linked-lists-add-two-numbers',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'imp-59-coin-change',
      'imp-49-kth-largest-element-in-an-array',
      'prep-linked-lists-merge-k-sorted-lists',
      'minimum-window-substring-core',
      'prep-arrays-trap-rain-water',
      'prep-design-design-in-memory-file-system',
      'imp-2-alien-dictionary',
      'imp-45-word-search-ii',
    ],
  },
  {
    companyId: 'linkedin',
    tagline: 'Explore reported questions across trees, graphs, and dynamic programming.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'climbing-stairs',
      'valid-palindrome-core',
      'prep-hash-maps-find-top-k-frequent-elements',
      'merge-intervals-core',
      'prep-trees-level-order',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'number-of-islands',
      'imp-46-search-in-rotated-sorted-array',
      'course-schedule',
      'edit-distance',
    ],
  },
  {
    companyId: 'salesforce',
    tagline: 'Explore reported questions across strings, trees, and graphs.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'prep-strings-longest-substring-with-unique',
      'prep-strings-group-anagrams',
      'merge-intervals-core',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'number-of-islands',
      'imp-46-search-in-rotated-sorted-array',
      'lru-cache-core',
      'three-sum-core',
      'course-schedule',
      'imp-45-word-search-ii',
    ],
  },
  {
    companyId: 'oracle',
    tagline: 'Explore reported questions across arrays, trees, and graph traversal.',
    itemIds: [
      'prep-arrays-two-sum',
      'validate-parentheses-core',
      'reverse-linked-list',
      'valid-palindrome-core',
      'prep-hash-maps-find-top-k-frequent-elements',
      'prep-strings-group-anagrams',
      'longest-substring',
      'merge-intervals-core',
      'prep-trees-level-order',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
      'course-schedule',
      'imp-10-word-ladder',
    ],
  },
  {
    companyId: 'nvidia',
    tagline: 'Explore reported questions across linked lists, trees, and dynamic programming.',
    itemIds: [
      'prep-arrays-two-sum',
      'reverse-linked-list',
      'climbing-stairs',
      'prep-strings-reverse-words-in-a-string',
      'number-of-islands',
      'imp-46-search-in-rotated-sorted-array',
      'lru-cache-core',
      'imp-34-generate-parentheses',
      'prep-trees-binary-tree-right-side-view',
      'imp-74-minimum-path-sum',
      'prep-linked-lists-merge-k-sorted-lists',
      'prep-arrays-trap-rain-water',
    ],
  },
] as const;

export function companyForPlanTemplate(templateId?: string) {
  return templateId?.startsWith('company-') ? getInterviewCompany(templateId.slice(8)) : undefined;
}

export const COMPANY_PLAN_TEMPLATES: readonly PlanTemplate[] = COMPANY_CURRICULA.map(
  ({ companyId, tagline, itemIds }) => {
    const company = getInterviewCompany(companyId);
    if (!company) throw new Error(`Unknown interview company: ${companyId}`);
    return {
      id: `company-${company.id}`,
      companyId: company.id,
      title: `${company.name} Interview Practice`,
      tagline,
      icon: 'Building2',
      itemIds,
    };
  },
);

function companyPlanTemplate(companyId: string) {
  const normalized = getInterviewCompany(companyId)?.id;
  if (!normalized) return undefined;
  return COMPANY_PLAN_TEMPLATES.find((template) => template.companyId === normalized);
}

/** Next unfinished item on that company's practice list, or null when none remain. */
export function nextCompanyTemplateItemId(
  companyId: string,
  isCompleted: (itemId: string) => boolean,
  excluded: ReadonlySet<string> = new Set(),
): string | null {
  const template = companyPlanTemplate(companyId);
  if (!template) return null;
  return template.itemIds.find((id) => !isCompleted(id) && !excluded.has(id)) ?? null;
}
