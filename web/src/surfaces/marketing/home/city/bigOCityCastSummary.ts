/**
 * Boot-safe view of the BigO City cast. The data lives in `lib/memory` so the
 * memory-language registry can read it without a lib → shell import.
 */
export {
  BIGO_CITY_CAST_IDS,
  BIGO_CITY_CAST_SUMMARY,
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  isBigOCityGuideId,
  normalizeProfileCharacterId,
} from '@/lib/memory/bigOCityCastSummary';
export type { BigOCityGuideId } from '@/lib/memory/bigOCityCastSummary';
