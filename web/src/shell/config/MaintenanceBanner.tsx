import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AlertTriangleIcon, CloudOffIcon, XIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getLastStorageWriteFailure, onStorageWriteFailure } from '@/store/persistence/storage';
import {
  allSyncs,
  getSyncStatus,
  subscribeSyncStatus,
  syncHasUnsavedWork,
  type SyncStatus,
} from '@/store/persistence/sync';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { AnnouncementBanner } from './AnnouncementBanner';
import { BackendStatusToast } from './BackendStatusToast';
import { useMaintenanceMode } from '@/platform/config/useSiteConfigFeatures';
import { openAuthDialog } from '@/platform/session/authDialogStore';

function MaintenanceNotice() {
  const { enabled, message } = useMaintenanceMode();
  if (!enabled) return null;

  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-warn bg-warnbg px-4 py-1 text-center text-sm text-warn"
    >
      <AlertTriangleIcon className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function StorageWriteFailureNotice() {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => onStorageWriteFailure(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getLastStorageWriteFailure(runtime), [runtime]);
  const failure = useSyncExternalStore(subscribe, getSnapshot);
  const [dismissed, setDismissed] = useState(false);
  // Every failed write publishes a fresh failure object, and a full quota fails
  // on every keystroke, so keying on the object undid Dismiss at once.
  const failureReason = failure?.reason ?? null;

  useEffect(() => {
    setDismissed(false);
  }, [failureReason]);

  if (!failure || dismissed) return null;

  const message =
    failure.reason === 'quota'
      ? 'Browser storage is full — your latest progress is not being saved on this device.'
      : 'Browser storage is unavailable — your latest progress is not being saved on this device.';

  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-warn bg-warnbg px-4 py-1 text-center text-sm text-warn"
    >
      <AlertTriangleIcon className="h-4 w-4 shrink-0" />
      <span>{message}</span>
      <button
        tabIndex={0}
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss storage warning"
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-current opacity-65 transition hover:bg-warn hover:text-warn-foreground hover:opacity-100"
      >
        <XIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * Sync health had no UI at all: a store whose push failed permanently, or whose
 * session died, kept working locally while the app went on implying the account
 * held the work. Only the two non-retrying states get a banner — `pending` is the
 * ordinary debounce window and would flash on every keystroke.
 */
function SyncFailureNotice() {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: (value: SyncStatus) => void) => subscribeSyncStatus(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getSyncStatus(runtime), [runtime]);
  const status = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const backend = useBackendStatus();
  const [retried, setRetried] = useState(false);

  // The notice stays mounted while it renders nothing, so without this a later,
  // untried failure would inherit "Retry again" from an earlier one.
  useEffect(() => {
    setRetried(false);
  }, [status]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const current = getSyncStatus(runtime);
      // `pending` already gets a last-chance push from the pagehide flush in
      // useLearningSync, so prompting on it would fire on almost every tab close.
      if (current.health === 'pending' || !syncHasUnsavedWork(current)) return;
      event.preventDefault();
      // Legacy browsers only show the prompt when returnValue is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [runtime]);

  if (status.health !== 'error' && status.health !== 'signed-out') return null;
  // During a confirmed outage the backend banner already says work is local-only,
  // and "Retry sync" would just fail again — don't stack two bars saying it twice.
  // A dead session is different: it survives the outage and still needs sign-in.
  if (status.health === 'error' && backend.health !== 'ok') return null;

  const message =
    status.health === 'signed-out'
      ? 'Your session ended — recent work is saved on this device only. Sign in again to sync it.'
      : 'Some recent work could not be saved to your account. It is safe on this device.';

  const retry = () => {
    // Every engine keeps its failed value marked dirty, so a flush re-pushes it.
    for (const engine of allSyncs()) engine.flush();
    setRetried(true);
  };

  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 border-b border-warn bg-warnbg px-4 py-1 text-center text-sm text-warn"
    >
      <CloudOffIcon className="h-4 w-4 shrink-0" />
      <span>{message}</span>
      {status.health === 'signed-out' ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            openAuthDialog({ tab: 'login', source: 'sync-signed-out', signInAgain: true })
          }
          className="shrink-0 rounded-full border border-warn px-2 py-0.5 text-xs font-semibold transition hover:bg-warn hover:text-warn-foreground"
        >
          Sign in
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={retry}
        className="shrink-0 rounded-full border border-warn px-2 py-0.5 text-xs font-semibold transition hover:bg-warn hover:text-warn-foreground"
      >
        {retried ? 'Retry again' : 'Retry sync'}
      </button>
    </div>
  );
}

export function MaintenanceBanner({ belowHeader = false }: { belowHeader?: boolean }) {
  return (
    <div
      data-status-rail
      data-below-header={belowHeader || undefined}
      className="relative z-[var(--z-dropdown,60)] flex shrink-0 flex-col"
    >
      <MaintenanceNotice />
      <AnnouncementBanner />
      <BackendStatusToast />
      <StorageWriteFailureNotice />
      <SyncFailureNotice />
    </div>
  );
}
