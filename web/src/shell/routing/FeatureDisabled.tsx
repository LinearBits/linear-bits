import { useWorkspaceNavigation } from '@/store/workspace';

export function FeatureDisabled({ feature }: { feature: string }) {
  const { goHome } = useWorkspaceNavigation();
  return (
    <div className="page-status-scroll p-8 text-center">
      <div className="max-w-md space-y-3">
        <h1 className="text-xl font-semibold text-ink">{feature} is unavailable</h1>
        {/* Visitor-facing: "Site Config" is the name of an operator console
            the reader cannot open, and "an admin" invites them to chase someone. */}
        <p className="text-sm text-muted-foreground">
          It may be paused for maintenance. Try again later.
        </p>
        <button
          type="button"
          onClick={goHome}
          className="text-sm font-medium text-accent hover:underline"
        >
          Back to home
        </button>
      </div>
    </div>
  );
}
