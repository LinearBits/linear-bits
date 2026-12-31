import type { ReactNode } from 'react';
import { useSiteConfig } from './siteConfigContext';
import { useFeatureGate } from './useSiteConfigFeatures';

export function FeatureGate({
  flags,
  children,
  fallback = null,
  whileResolving = null,
}: {
  flags: readonly string[];
  children: ReactNode;
  fallback?: ReactNode;
  whileResolving?: ReactNode;
}): ReactNode {
  const { settled } = useSiteConfig();
  const gate = useFeatureGate();
  if (!settled && flags.length > 0) return whileResolving;
  return gate(flags) ? children : fallback;
}
