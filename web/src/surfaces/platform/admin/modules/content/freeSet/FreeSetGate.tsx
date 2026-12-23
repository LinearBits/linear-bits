import { useEffect, type ReactNode } from 'react';
import { LockIcon } from 'lucide-react';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import type { FreeSetModel } from './useFreeSetModel';

/**
 * The shared shell of the three read-only Free Practice panels: it starts the
 * model's one load, shows its loading and failure states with a Retry, and
 * renders the panel only once the fixed policy has been read. A failed read is
 * never shown as an empty policy.
 */
export function FreeSetGate({ model, children }: { model: FreeSetModel; children: ReactNode }) {
  const { activate } = model;
  useEffect(() => {
    activate();
  }, [activate]);

  if (model.loading) return <LoadingLine>Loading Free Practice policy…</LoadingLine>;
  if (!model.loaded) {
    return (
      <ErrorRetry
        message={model.loadError || 'Free Practice policy unavailable'}
        onRetry={model.reload}
      />
    );
  }
  return <>{children}</>;
}

/** The one-line reminder that v1 is frozen with the public preview contract. */
export function FixedPolicyNote({ version, children }: { version: string; children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[11px] text-ink3">
      <LockIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
      <span>
        Free Practice {version} is fixed. {children}
      </span>
    </p>
  );
}
