import { isPrimaryChainVariant } from '@/lib/run/runnerVariantIdentity';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';

export function useSelectedAlternativeVariant() {
  const studioContent = useCodeStudioContentOptional();
  const activeVariant = studioContent
    ? (studioContent.variants[studioContent.active] ?? studioContent.code)
    : undefined;
  return activeVariant && !isPrimaryChainVariant(activeVariant) ? activeVariant : undefined;
}
