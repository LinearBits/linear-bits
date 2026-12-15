const pendingSources = new Set<string>();
let beforeUnloadInstalled = false;

const beforeUnload = (event: BeforeUnloadEvent) => {
  if (pendingSources.size === 0) return;
  event.preventDefault();
  event.returnValue = '';
};

function syncBeforeUnload(): void {
  if (typeof window === 'undefined') return;
  const shouldInstall = pendingSources.size > 0;
  if (shouldInstall === beforeUnloadInstalled) return;
  if (shouldInstall) window.addEventListener('beforeunload', beforeUnload);
  else window.removeEventListener('beforeunload', beforeUnload);
  beforeUnloadInstalled = shouldInstall;
}

export function setPendingRecordingRisk(source: string, pending: boolean): void {
  const hadSource = pendingSources.has(source);
  if (hadSource === pending) return;
  if (pending) pendingSources.add(source);
  else pendingSources.delete(source);
  syncBeforeUnload();
}

export function hasPendingRecordingRisk(): boolean {
  return pendingSources.size > 0;
}

let confirmedSyncDepth = 0;

export function confirmPendingRecordingNavigation(): boolean {
  if (confirmedSyncDepth > 0 || pendingSources.size === 0) return true;
  if (typeof window === 'undefined') return true;
  if (typeof window.confirm !== 'function') return false;
  return window.confirm(
    'An interview recording is active or unsaved. Leaving may lose it. Continue?',
  );
}

export function withPendingRecordingConfirmation<T>(action: () => T): T | false {
  if (!confirmPendingRecordingNavigation()) return false;
  confirmedSyncDepth += 1;
  try {
    return action();
  } finally {
    confirmedSyncDepth -= 1;
  }
}

export function __resetPendingRecordingGuardForTests(): void {
  confirmedSyncDepth = 0;
  pendingSources.clear();
  syncBeforeUnload();
}
