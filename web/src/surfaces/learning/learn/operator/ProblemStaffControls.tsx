import { lazy, Suspense } from 'react';
import type { ProblemStaffTarget } from './problemStaffApi';
import { useOperatorAccess } from './useOperatorAccess';

const ProblemStaffPanel = lazy(() =>
  import('./ProblemStaffPanel').then((module) => ({ default: module.ProblemStaffPanel })),
);

/**
 * Staff-only controls on a problem page: verification, memory-room
 * publication and default, and (for the platform owner) Free/Pro access.
 * Learners get nothing — not even the panel's chunk.
 */
export function ProblemStaffControls({
  className,
  ...target
}: ProblemStaffTarget & { className?: string }) {
  const access = useOperatorAccess();
  if (!access.canView) return null;
  return (
    <Suspense fallback={null}>
      <ProblemStaffPanel target={target} access={access} {...(className ? { className } : {})} />
    </Suspense>
  );
}
