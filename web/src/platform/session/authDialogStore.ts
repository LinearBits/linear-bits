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

let active: ActiveRequest | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function openAuthDialog(request: AuthDialogRequest = {}): number | null {
  if (active) return null;
  seq += 1;
  active = { ...request, id: seq };
  emit();
  return seq;
}

export function closeAuthDialog(result: AuthDialogCloseResult, id?: number): void {
  const request = active;
  if (!request) return;
  if (id !== undefined && request.id !== id) return;
  active = null;
  emit();
  request.onClose?.(result);
}

export function authDialogRequest(): ActiveRequest | null {
  return active;
}

export function isAuthDialogOpen(): boolean {
  return active !== null;
}

function subscribeAuthDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAuthDialogRequest(): ActiveRequest | null {
  return useSyncExternalStore(subscribeAuthDialog, authDialogRequest, () => null);
}

/** @internal */
export function resetAuthDialogForTests(): void {
  active = null;
  listeners.clear();
}
