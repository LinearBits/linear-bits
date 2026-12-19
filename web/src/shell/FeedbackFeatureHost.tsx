import { Suspense, lazy } from 'react';
import { FeatureGate } from './config/FeatureGate';

const FeedbackHost = lazy(() =>
  import('@/surfaces/platform/feedback/FeedbackHost').then((m) => ({ default: m.FeedbackHost })),
);

export function FeedbackFeatureHost() {
  // `FeatureGate` withholds the subtree until config settles so the launcher
  // cannot flash on the default and the lazy chunk never loads when disabled.
  return (
    <FeatureGate flags={['feedback']}>
      <Suspense fallback={null}>
        <FeedbackHost />
      </Suspense>
    </FeatureGate>
  );
}
