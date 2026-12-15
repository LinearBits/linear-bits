import { serviceWorkerUpdateReady } from '@/lib/runtime/shouldDeferServiceWorkerReload';
import { createVisibleUpdateCheck } from '@/lib/runtime/serviceWorkerUpdateCheck';
import { resolveServiceWorkerRegister } from '@/lib/runtime/pwaRegisterModule';
import { reportCrash } from '@/lib/telemetry/crashReporter';

export function installServiceWorker(pwaModule: unknown, flushPendingSyncs: () => void): void {
  // A new build must not reload the tab out from under someone mid-edit, and it
  // must not be dismissable either — a declined update leaves the tab on dead
  // hashed chunks. Studio/plans/admin wait for idle or a hidden tab. Marketing
  // routes (home, pricing, about, legal) apply immediately so a ship is not
  // stuck behind the precached index.html. A stale lazy chunk requested before
  // then is caught by the preload recovery.
  const IDLE_BEFORE_UPDATE_MS = 60_000;
  // sw.js is served no-store, so every check is a full origin fetch. A visible
  // tab polls every 15 minutes, and focus/visibility checks are throttled to one
  // per 5 minutes after the last completed check; a stale lazy chunk before then
  // is still caught by the preload recovery.
  const UPDATE_CHECK_MS = 15 * 60_000;
  const UPDATE_CHECK_MIN_GAP_MS = 5 * 60_000;

  const registerSW = resolveServiceWorkerRegister(pwaModule);
  if (!registerSW) {
    const error = new Error('Service worker registration module is unavailable');
    console.warn(error.message);
    reportCrash(error, { where: 'service-worker-register' });
    return;
  }
  let pendingUpdate: (() => void) | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  // Set only once this tab applies its own update — never while that
  // update is still deferred, or a controllerchange caused by ANOTHER tab
  // would reload this one mid-edit. With clientsClaim on, calling updateSW(true)
  // makes the NEW worker claim every client — including this tab —
  // which fires this tab's own onNeedReload too, not just other tabs'.
  // That reload has already been through the full safe schedule below
  // (idle/hidden gate, flush) once; onNeedReload
  // must finish it immediately rather than re-running the same gate a
  // second time and leaving the tab on stale JS against an
  // already-active worker for up to another IDLE_BEFORE_UPDATE_MS.
  let expectingOwnReload = false;

  const applyPendingUpdate = () => {
    const apply = pendingUpdate;
    if (!apply) return;
    pendingUpdate = null;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
    flushPendingSyncs();
    apply();
  };

  const applyOrWait = (trigger: 'update' | 'idle' | 'hidden') => {
    if (serviceWorkerUpdateReady(trigger)) applyPendingUpdate();
    else restartIdleCountdown();
  };

  const restartIdleCountdown = () => {
    if (!pendingUpdate) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => applyOrWait('idle'), IDLE_BEFORE_UPDATE_MS);
  };

  // Shared by this tab's own update (onNeedRefresh) and a controllerchange
  // caused by a DIFFERENT tab applying the same update (onNeedReload) —
  // both must go through the identical safe schedule: flush pending writes,
  // mark the reload expected, and wait for idle/hidden instead of tearing a
  // mid-edit tab down immediately.
  const deferOrApply = (apply: () => void) => {
    pendingUpdate = apply;
    applyOrWait('update');
  };

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      deferOrApply(() => {
        expectingOwnReload = true;
        void updateSW(true);
      });
    },
    onNeedReload() {
      if (expectingOwnReload) {
        expectingOwnReload = false;
        if (serviceWorkerUpdateReady('idle')) {
          window.location.reload();
          return;
        }
      }
      // A DIFFERENT tab already told its worker to skip waiting, so this
      // tab's controller has switched without this tab ever seeing its
      // own onNeedRefresh. Workbox's default here is an immediate,
      // unconditional window.location.reload() — that bypasses every
      // safeguard below, so take it over instead of letting it fire.
      deferOrApply(() => window.location.reload());
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // `update()` rejects while the network is unreachable, and this runs on
      // every focus, visibility change and interval tick — a bare `void` turned
      // an offline tab into a steady stream of unhandled rejections (and Sentry
      // noise). A failed check just means the next one tries again.
      const check = createVisibleUpdateCheck(() => registration.update());
      // Registration itself just fetched sw.js.
      let lastCheckedAt = Date.now();
      const throttledCheck = () => {
        if (Date.now() - lastCheckedAt < UPDATE_CHECK_MIN_GAP_MS) return;
        void check()?.then(() => {
          lastCheckedAt = Date.now();
        });
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') throttledCheck();
      });
      window.addEventListener('focus', throttledCheck);
      window.setInterval(throttledCheck, UPDATE_CHECK_MS);
    },
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') applyOrWait('hidden');
  });
  for (const event of ['pointerdown', 'keydown'] as const) {
    window.addEventListener(event, restartIdleCountdown, { passive: true });
  }
}
