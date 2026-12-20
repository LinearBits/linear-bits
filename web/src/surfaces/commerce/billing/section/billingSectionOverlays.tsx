import { lazy, Suspense } from 'react';

const CompanyCoverageNotice = lazy(() =>
  import('../enterprise/CompanyCoverageNotice').then((m) => ({
    default: m.CompanyCoverageNotice,
  })),
);
const CancelPlanDialog = lazy(() =>
  import('./CancelPlanDialog').then((m) => ({
    default: m.CancelPlanDialog,
  })),
);

export function LazyCompanyCoverageNotice(props: {
  signedIn: boolean;
  covered: boolean;
  ownPlanRenews: boolean;
}) {
  return (
    <Suspense fallback={null}>
      <CompanyCoverageNotice {...props} />
    </Suspense>
  );
}

export function LazyCancelPlanDialog(props: {
  open: boolean;
  planName: string;
  onClose: () => void;
  onContinueToPortal: () => void;
  onKept: () => void;
}) {
  if (!props.open) return null;
  return (
    <Suspense fallback={null}>
      <CancelPlanDialog {...props} />
    </Suspense>
  );
}
