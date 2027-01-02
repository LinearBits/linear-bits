import { AlertTriangleIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { SavedCanvasOpenTarget } from './SavedCanvasRow';

export const SIGN_IN_MESSAGE = 'Sign in to save canvases to your account.';
export const PRO_MESSAGE = 'Saved canvases are part of Pro.';

export function canvasErrorMessage(
  result: { status: number; error?: string },
  fallback: string,
): string {
  if (result.status === 401 || result.status === 403) return SIGN_IN_MESSAGE;
  if (result.status === 402) return PRO_MESSAGE;
  return result.error ?? fallback;
}

export function SavedCanvasesStatusBanner({
  error,
  needsSignIn,
  onAction,
}: {
  error: string;
  needsSignIn: boolean;
  onAction: () => void;
}) {
  const isGateNotice = error === SIGN_IN_MESSAGE || error === PRO_MESSAGE;
  if (isGateNotice) {
    return (
      <div
        role="status"
        className={cn(
          'saved-canvases__gate flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-edge bg-surface-75 px-3 py-2.5 text-ink2',
          chromeText.xs,
        )}
      >
        <span className="min-w-0 flex-1">{error}</span>
        <button
          tabIndex={0}
          type="button"
          className="rounded-md bg-accent px-2.5 py-1 font-semibold text-[var(--accent-contrast)] transition-transform active:scale-[0.97] hover:brightness-105"
          onClick={onAction}
        >
          {needsSignIn ? 'Sign in' : 'Get Pro'}
        </button>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className={cn(
        'saved-canvases__error flex items-start gap-1.5 rounded-md border border-bad/30 bg-bad/10 px-2 py-1.5 text-bad',
        chromeText.xs,
      )}
    >
      <AlertTriangleIcon className="mt-0.5 h-3 w-3 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <span>{error}</span>
      </div>
    </div>
  );
}

export function SavedCanvasesConflictBanner({
  conflict,
  busy,
  pending,
  onReload,
  onOverwrite,
}: {
  conflict: SavedCanvasOpenTarget;
  busy: boolean;
  pending: boolean;
  onReload: () => void;
  onOverwrite: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'saved-canvases__conflict flex flex-col items-start gap-1.5 rounded-md border border-warn/30 bg-warn/10 px-2 py-1.5 text-ink',
        chromeText.xs,
      )}
    >
      <span>{`“${conflict.title}” was saved somewhere else after you opened it.`}</span>
      <div className="flex items-center gap-1.5">
        <button
          tabIndex={0}
          type="button"
          disabled={busy || pending}
          onClick={onReload}
          className="rounded border border-edge bg-panel px-2 py-1 font-semibold text-ink hover:border-accent/50 hover:text-accent disabled:opacity-50"
        >
          Reload saved
        </button>
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          disabled={busy}
          onClick={onOverwrite}
          className="rounded border border-edge bg-panel px-2 py-1 text-ink2 hover:border-accent/50 hover:text-accent disabled:opacity-50"
        >
          Keep mine
        </button>
      </div>
    </div>
  );
}
