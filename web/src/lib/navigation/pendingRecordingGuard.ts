const RECORDING_RISK_QUERY_EVENT = 'linearbits:recording-risk-query';
const RECORDING_RISK_HAS_EVENT = 'linearbits:recording-risk-has';
const RECORDING_RISK_CLEAR_EVENT = 'linearbits:recording-risk-clear';
const RECORDING_CONFIRM_DEPTH_EVENT = 'linearbits:recording-confirm-depth';

function isSourcePending(source: string): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { source, found: false };
  window.dispatchEvent(new CustomEvent(RECORDING_RISK_QUERY_EVENT, { detail }));
  return detail.found;
}

export function setPendingRecordingRisk(source: string, pending: boolean): void {
  if (typeof window === 'undefined') return;
  if (!pending) {
    window.dispatchEvent(new CustomEvent(RECORDING_RISK_CLEAR_EVENT, { detail: { source } }));
    return;
  }
  if (isSourcePending(source)) return;
  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };
  const onQuery = (event: Event) => {
    const detail = (event as CustomEvent<{ source: string; found: boolean }>).detail;
    if (detail?.source === source) detail.found = true;
  };
  const onHas = (event: Event) => {
    const detail = (event as CustomEvent<{ pending: boolean }>).detail;
    if (detail) detail.pending = true;
  };
  const onClear = (event: Event) => {
    const detail = (event as CustomEvent<{ source: string }>).detail;
    if (detail?.source !== source && detail?.source !== '*') return;
    window.removeEventListener(RECORDING_RISK_QUERY_EVENT, onQuery);
    window.removeEventListener(RECORDING_RISK_HAS_EVENT, onHas);
    window.removeEventListener(RECORDING_RISK_CLEAR_EVENT, onClear);
    window.removeEventListener('beforeunload', onBeforeUnload);
  };
  window.addEventListener(RECORDING_RISK_QUERY_EVENT, onQuery);
  window.addEventListener(RECORDING_RISK_HAS_EVENT, onHas);
  window.addEventListener(RECORDING_RISK_CLEAR_EVENT, onClear);
  window.addEventListener('beforeunload', onBeforeUnload);
}

export function hasPendingRecordingRisk(): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { pending: false };
  window.dispatchEvent(new CustomEvent(RECORDING_RISK_HAS_EVENT, { detail }));
  return detail.pending;
}

function isConfirmedSyncActive(): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { active: false };
  window.dispatchEvent(new CustomEvent(RECORDING_CONFIRM_DEPTH_EVENT, { detail }));
  return detail.active;
}

export function confirmPendingRecordingNavigation(): boolean {
  if (isConfirmedSyncActive() || !hasPendingRecordingRisk()) return true;
  if (typeof window === 'undefined') return true;
  if (typeof window.confirm !== 'function') return false;
  return window.confirm(
    'An interview recording is active or unsaved. Leaving may lose it. Continue?',
  );
}

export function withPendingRecordingConfirmation<T>(action: () => T): T | false {
  if (!confirmPendingRecordingNavigation()) return false;
  if (typeof window === 'undefined') return action();
  const markActive = (event: Event) => {
    const detail = (event as CustomEvent<{ active: boolean }>).detail;
    if (detail) detail.active = true;
  };
  window.addEventListener(RECORDING_CONFIRM_DEPTH_EVENT, markActive);
  try {
    return action();
  } finally {
    window.removeEventListener(RECORDING_CONFIRM_DEPTH_EVENT, markActive);
  }
}

export function __resetPendingRecordingGuardForTests(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RECORDING_RISK_CLEAR_EVENT, { detail: { source: '*' } }));
}
