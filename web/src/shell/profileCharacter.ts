import {
  BIGO_CITY_CAST_SUMMARY,
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  DEFAULT_PROFILE_CHARACTER_ID,
  normalizeProfileCharacterId,
  type BigOCityCastSummary,
  type BigOCityGuideId,
} from '@/lib/memory/bigOCityCastSummary';

/**
 * Buffer is the account-image default: anyone who has not picked a cast
 * member — including legacy random `avatar_seed` hashes — shows this face.
 */
export { DEFAULT_PROFILE_CHARACTER_ID, normalizeProfileCharacterId };

/**
 * The summary, not the full cast: the account avatar renders in the header on
 * first paint, and the full cast resolves its portraits through the shared
 * asset manifest. Callers that need the 1024² CDN plate (`hero` avatars, the
 * companion picker's preview) read it from `bigOCityCast` themselves.
 */
export const PROFILE_CHARACTERS = BIGO_CITY_CAST_SUMMARY;

export type ProfileCharacterId = BigOCityGuideId;

export function profileCharacter(value: unknown): BigOCityCastSummary {
  return BIGO_CITY_CAST_SUMMARY_BY_ID[normalizeProfileCharacterId(value)];
}

export const PROFILE_CHARACTER_PICKER_ATTR = 'data-profile-character-picker';
