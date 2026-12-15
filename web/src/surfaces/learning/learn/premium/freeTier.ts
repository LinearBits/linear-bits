import { useMemo } from 'react';
import {
  freeTierSummary,
  joinPhrases,
  useFreeTierPolicy,
  type FreeTierHighlight,
} from '@/hooks/useFreeTierPolicy';
import { PREMIUM_CONTENT, usePremiumFeature } from './premiumFeatures';

export { freeTierSummary, joinPhrases, useFreeTierPolicy, type FreeTierHighlight };

const NO_COURSE_TITLE = (): string | undefined => undefined;

/**
 * The policy plus whether to PAINT free markers for this viewer. Use it on
 * catalog surfaces, which already resolve entitlements to decide lock state;
 * prefer {@link useFreeTierPolicy} anywhere that only needs the sentence.
 */
export function useFreeTierHighlight(
  courseTitle: (courseId: string) => string | undefined = NO_COURSE_TITLE,
): FreeTierHighlight {
  const policy = useFreeTierPolicy(courseTitle);
  const { allowed } = usePremiumFeature(PREMIUM_CONTENT);
  return useMemo(() => ({ ...policy, showBadges: policy.enabled && !allowed }), [policy, allowed]);
}
