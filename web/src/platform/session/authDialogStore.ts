import { useSyncExternalStore, type RefObject } from 'react';

type AuthTab = 'login' | 'signup' | 'forgot';

export type AuthDialogCloseResult = Readonly<{ signedIn: boolean }>;

export type AuthDialogRequest = Readonly<{
  /** Tab the panel opens on. Defaults to sign-in. */
  tab?: AuthTab;
  /**
   * Anchor the panel to the control that asked for it. Unanchored requests
   * render as the centered sheet.
   */
  anchorRef?: RefObject<HTMLElement | null>;
  /**
   * Somebody signed in is asked to sign in once more (a workspace wants another
   * way, or a fresh sign-in): the panel stays until they do or close it.
   */
  signInAgain?: true;
  /** Where the request came from, for telemetry and debugging. */
  source?: string;
  /** Called once when the panel closes, with the session state at that moment. */
  onClose?: (result: AuthDialogCloseResult) => void;
}>;

type ActiveRequest = AuthDialogRequest & { id: number };

const AUTH_DIALOG_CHANGE_EVENT = 'linearbits:auth-dialog-change';
const AUTH_DIALOG_QUERY_EVENT = 'linearbits:auth-dialog-query';
const AUTH_DIALOG_CLOSE_EVENT = 'linearbits:auth-dialog-close';
const AUTH_DIALOG_RESET_EVENT = 'linearbits:auth-dialog-reset';
const AUTH_DIALOG_SEQ_EVENT = 'linearbits:auth-dialog-seq';

function emit(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_DIALOG_CHANGE_EVENT));
}

function nextRequestId(): number {
  if (typeof window === 'undefined') return Date.now();
  const detail = { max: 0 };
  window.dispatchEvent(new CustomEvent(AUTH_DIALOG_SEQ_EVENT, { detail }));
  return detail.max > 0 ? detail.max + 1 : 1;
}

export function openAuthDialog(request: AuthDialogRequest = {}): number | null {
  if (typeof window === 'undefined') return null;
  if (authDialogRequest()) return null;
  const id = nextRequestId();
  const active: ActiveRequest = { ...request, id };
  let open = true;
  const cleanup = () => {
    open = false;
    window.removeEventListener(AUTH_DIALOG_QUERY_EVENT, onQuery);
    window.removeEventListener(AUTH_DIALOG_CLOSE_EVENT, onClose);
    window.removeEventListener(AUTH_DIALOG_RESET_EVENT, onReset);
    window.removeEventListener(AUTH_DIALOG_SEQ_EVENT, onSeq);
  };
  const onQuery = (event: Event) => {
    const detail = (event as CustomEvent<{ request: ActiveRequest | null }>).detail;
    if (open && detail && detail.request === null) detail.request = active;
  };
  const onSeq = (event: Event) => {
    const detail = (event as CustomEvent<{ max: number }>).detail;
    if (detail && id > detail.max) detail.max = id;
  };
  const onClose = (event: Event) => {
    const detail = (event as CustomEvent<{ result: AuthDialogCloseResult; id?: number }>).detail;
    if (!open || !detail) return;
    if (detail.id !== undefined && id !== detail.id) return;
    cleanup();
    emit();
    active.onClose?.(detail.result);
  };
  const onReset = () => {
    if (!open) return;
    cleanup();
    emit();
  };
  window.addEventListener(AUTH_DIALOG_QUERY_EVENT, onQuery);
  window.addEventListener(AUTH_DIALOG_CLOSE_EVENT, onClose);
  window.addEventListener(AUTH_DIALOG_RESET_EVENT, onReset);
  window.addEventListener(AUTH_DIALOG_SEQ_EVENT, onSeq);
  emit();
  return id;
}

export function closeAuthDialog(result: AuthDialogCloseResult, id?: number): void {
  if (typeof window === 'undefined') return;
  const detail = id !== undefined ? { result, id } : { result };
  window.dispatchEvent(new CustomEvent(AUTH_DIALOG_CLOSE_EVENT, { detail }));
}

export function authDialogRequest(): ActiveRequest | null {
  if (typeof window === 'undefined') return null;
  const detail: { request: ActiveRequest | null } = { request: null };
  window.dispatchEvent(new CustomEvent(AUTH_DIALOG_QUERY_EVENT, { detail }));
  return detail.request;
}

export function isAuthDialogOpen(): boolean {
  return authDialogRequest() !== null;
}

function subscribeAuthDialog(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(AUTH_DIALOG_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener(AUTH_DIALOG_CHANGE_EVENT, handler);
  };
}

export function useAuthDialogRequest(): ActiveRequest | null {
  return useSyncExternalStore(subscribeAuthDialog, authDialogRequest, () => null);
}

/** @internal */
export function resetAuthDialogForTests(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_DIALOG_RESET_EVENT));
}
