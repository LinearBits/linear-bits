import { useEffect } from 'react';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { loadSkillVocabulary, skillVocabularyVersion, useLiveTechSkills } from './vocabulary';

/**
 * Subscribes to the skill vocabulary and, while the encyclopedia is on, loads
 * it once `wanted`. Returns a version to key memos on (it bumps when the
 * encyclopedia's entries land) and whether the encyclopedia is open.
 */
export function useSkillVocabulary(wanted = true): { version: number; encyclopediaOn: boolean } {
  const encyclopediaOn = useFeatureFlag('tech');
  useEffect(() => {
    if (encyclopediaOn && wanted) loadSkillVocabulary();
  }, [encyclopediaOn, wanted]);
  useLiveTechSkills();
  return { version: skillVocabularyVersion(), encyclopediaOn };
}
