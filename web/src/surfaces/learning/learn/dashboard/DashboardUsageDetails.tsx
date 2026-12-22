import { lazy, Suspense, useState } from 'react';

const DashboardRunsCard = lazy(() =>
  import('./DashboardRunsCard').then((m) => ({ default: m.DashboardRunsCard })),
);
const DashboardWalletCard = lazy(() =>
  import('./DashboardWalletCard').then((m) => ({ default: m.DashboardWalletCard })),
);
const ProAllowanceHud = lazy(() =>
  import('@/surfaces/commerce/billing/usage/ProAllowanceHud').then((m) => ({
    default: m.ProAllowanceHud,
  })),
);

/**
 * Collapsed Usage & allowance disclosure panel. Child widgets are lazy-loaded
 * and latch on first expand so they stay off the dashboard's initial JS closure
 * and do not re-fetch when re-closed.
 */
export function DashboardUsageDetails() {
  const [opened, setOpened] = useState(false);

  return (
    <details
      className="group rounded-lg border border-edge bg-panel"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary className="cursor-pointer list-none px-4 py-2.5 text-xs font-medium text-ink2 hover:text-ink [&::-webkit-details-marker]:hidden">
        Usage &amp; allowance
      </summary>
      {opened ? (
        <Suspense fallback={null}>
          <div className="flex flex-col gap-3 border-t border-edge p-3.5">
            <ProAllowanceHud compact />
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-1">
              <DashboardRunsCard />
              <DashboardWalletCard />
            </div>
          </div>
        </Suspense>
      ) : null}
    </details>
  );
}
