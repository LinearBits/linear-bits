import type { ReactNode } from 'react';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';

export function SystemListBody({
  state,
  onRetry,
  children,
}: {
  state: { status: string; error?: string | undefined; hasData: boolean };
  onRetry: () => void;
  children: ReactNode;
}) {
  if (state.status === 'error' && !state.hasData) {
    return (
      <div className="p-3">
        <ErrorRetry message={state.error ?? 'Could not load'} onRetry={onRetry} layout="banner" />
      </div>
    );
  }
  if (state.status === 'loading' && !state.hasData) {
    return (
      <div className="p-3">
        <LoadingLine>Loading…</LoadingLine>
      </div>
    );
  }
  return (
    <>
      {state.status === 'error' ? (
        <div className="px-3 pt-2">
          <ErrorRetry message={state.error ?? 'Could not load'} onRetry={onRetry} layout="banner" />
        </div>
      ) : null}
      {children}
    </>
  );
}

export function systemErrorOf(state: { status: string } & { error?: string }) {
  return state.status === 'error' ? state.error : undefined;
}
