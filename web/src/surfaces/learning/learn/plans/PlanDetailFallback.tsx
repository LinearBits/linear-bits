import { Suspense, type ReactNode } from 'react';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { FREE_PRACTICE_TEMPLATE_ID } from './data/planTemplatesApi';

export function isFreePracticePlan(
  candidate: { sourceTemplateId?: string | null } | null | undefined,
): boolean {
  return candidate?.sourceTemplateId === FREE_PRACTICE_TEMPLATE_ID;
}

function PlanLockedDetailView({ onBack }: { onBack: () => void }) {
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-start gap-4 overflow-y-auto p-6">
      <FeaturePlanGate
        feature="plans"
        variant="inline"
        title="Curated and saved practice plans come with Pro"
        lede="The 24-problem Free Practice Plan and Junior company playbooks stay open on every plan. Upgrade to Pro for curated sets, company problem sets, custom sessions, and saved plans."
      >
        {null}
      </FeaturePlanGate>
      <button tabIndex={0} type="button" className="text-sm underline" onClick={onBack}>
        Back to Practice
      </button>
    </div>
  );
}

export function PlanDetailHost({
  locked,
  onBack,
  children,
}: {
  locked: boolean;
  onBack: () => void;
  children: ReactNode;
}) {
  if (locked) return <PlanLockedDetailView onBack={onBack} />;
  return <Suspense fallback={<p role="status">Opening practice set…</p>}>{children}</Suspense>;
}

export function PlanDetailLoadingFallback({
  failed,
  onRetry,
  onBack,
}: {
  failed: boolean;
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col items-start gap-4 overflow-y-auto p-6">
      {failed ? (
        <>
          <p role="alert">This practice set could not be opened.</p>
          <button
            tabIndex={0}
            type="button"
            className="rounded-lg border border-edge bg-panel px-4 py-2 text-sm font-semibold"
            onClick={onRetry}
          >
            Retry opening plan
          </button>
        </>
      ) : (
        <p role="status">Opening practice set…</p>
      )}
      <button tabIndex={0} type="button" className="text-sm underline" onClick={onBack}>
        Back to Practice
      </button>
    </div>
  );
}
