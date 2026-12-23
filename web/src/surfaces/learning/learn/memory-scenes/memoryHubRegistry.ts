import { ALGORITHM_MEMORY_FAMILIES_PART_A } from './memoryHubFamiliesPartA';
import { ALGORITHM_MEMORY_FAMILIES_PART_B } from './memoryHubFamiliesPartB';
import {
  MEMORY_HUB_ALGORITHM_IDS,
  type AlgorithmMemoryCatalogItem,
  type AlgorithmMemoryDistrict,
  type AlgorithmMemoryFamily,
  type AlgorithmMemoryFamilyId,
} from './memoryHubTypes';

export const ALGORITHM_MEMORY_FAMILIES = [
  ...ALGORITHM_MEMORY_FAMILIES_PART_A,
  ...ALGORITHM_MEMORY_FAMILIES_PART_B,
] as const satisfies readonly AlgorithmMemoryFamily[];

const ALGORITHM_MEMORY_FAMILIES_BY_ID = new Map<AlgorithmMemoryFamilyId, AlgorithmMemoryFamily>(
  ALGORITHM_MEMORY_FAMILIES.map((family) => [family.id, family]),
);

function normalized(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function includesClassifierToken(value: string, token: string): boolean {
  const normalizedToken = normalized(token);
  return normalizedToken.length > 0 && value.includes(normalizedToken);
}

function districtMatchScore(
  item: AlgorithmMemoryCatalogItem,
  district: AlgorithmMemoryDistrict,
): number {
  const title = normalized(item.title);
  const titleScore = district.classifier.titleIncludes.reduce((best, token) => {
    const normalizedToken = normalized(token);
    if (!includesClassifierToken(title, normalizedToken)) return best;
    return Math.max(best, (title === normalizedToken ? 2_000 : 1_000) + normalizedToken.length);
  }, 0);

  const tags = item.tags.map(normalized);
  const tagScore = district.classifier.tags.reduce((best, token) => {
    const normalizedToken = normalized(token);
    const exact = tags.some((tag) => tag === normalizedToken);
    const partial = !exact && tags.some((tag) => tag.includes(normalizedToken));
    return Math.max(
      best,
      exact ? 500 + normalizedToken.length : partial ? 250 + normalizedToken.length : 0,
    );
  }, 0);
  return Math.max(titleScore, tagScore);
}

export function isAlgorithmMemoryFamilyId(value: string): value is AlgorithmMemoryFamilyId {
  return (MEMORY_HUB_ALGORITHM_IDS as readonly string[]).includes(value);
}

export function algorithmMemoryFamilyFor(
  id: string | null | undefined,
): AlgorithmMemoryFamily | undefined {
  return id && isAlgorithmMemoryFamilyId(id) ? ALGORITHM_MEMORY_FAMILIES_BY_ID.get(id) : undefined;
}

export function algorithmMemoryDistrictFor(
  item: AlgorithmMemoryCatalogItem,
  family: AlgorithmMemoryFamily,
): AlgorithmMemoryDistrict {
  return algorithmMemoryDistrictMatchFor(item, family).district;
}

export function algorithmMemoryDistrictMatchFor(
  item: AlgorithmMemoryCatalogItem,
  family: AlgorithmMemoryFamily,
): { district: AlgorithmMemoryDistrict; matched: boolean } {
  let best: AlgorithmMemoryDistrict | undefined;
  let bestScore = 0;
  for (const district of family.districts) {
    const score = districtMatchScore(item, district);
    if (score > bestScore) {
      best = district;
      bestScore = score;
    }
  }
  if (best) return { district: best, matched: true };
  return {
    district: family.districts.find((district) => district.fallback) ?? family.districts[0]!,
    matched: false,
  };
}
