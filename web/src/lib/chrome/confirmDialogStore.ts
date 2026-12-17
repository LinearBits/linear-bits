export interface ConfirmDialogRequest {
  readonly kind: 'confirm' | 'alert';
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly tone: 'danger' | 'primary';
}

export interface ConfirmOptions {
  readonly title?: string;
  readonly body: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly tone?: 'danger' | 'primary';
}

export interface ConfirmDialogEventDetail {
  readonly request: ConfirmDialogRequest;
  readonly resolve: (accepted: boolean) => void;
  handled: boolean;
}

export const CONFIRM_DIALOG_EVENT = 'linearbits:confirm-dialog';

/**
 * Opens the app's accessible focus-trapped ConfirmDialog when mounted in the
 * shell, falling back to `window.confirm` only in isolated test harnesses that
 * do not mount `AppConfirmDialogHost`.
 */
export function requestConfirm(input: string | ConfirmOptions): Promise<boolean> {
  const body = typeof input === 'string' ? input : input.body;
  if (typeof window === 'undefined') return Promise.resolve(false);
  const request: ConfirmDialogRequest = {
    kind: 'confirm',
    title: typeof input === 'string' ? 'Confirm action' : (input.title ?? 'Confirm action'),
    body,
    confirmLabel: typeof input === 'string' ? 'Confirm' : (input.confirmLabel ?? 'Confirm'),
    cancelLabel: typeof input === 'string' ? 'Cancel' : (input.cancelLabel ?? 'Cancel'),
    tone: typeof input === 'string' ? 'danger' : (input.tone ?? 'danger'),
  };
  return new Promise<boolean>((resolve) => {
    const detail: ConfirmDialogEventDetail = { request, resolve, handled: false };
    window.dispatchEvent(
      new CustomEvent<ConfirmDialogEventDetail>(CONFIRM_DIALOG_EVENT, { detail }),
    );
    if (!detail.handled) {
      resolve(typeof window.confirm === 'function' ? window.confirm(body) : false);
    }
  });
}

/**
 * Opens an accessible alert modal when mounted in the shell, falling back to
 * `window.alert` only in isolated test harnesses without the host mounted.
 */
export function requestAlert(input: string | { title?: string; body: string }): Promise<void> {
  const body = typeof input === 'string' ? input : input.body;
  if (typeof window === 'undefined') return Promise.resolve();
  const request: ConfirmDialogRequest = {
    kind: 'alert',
    title: typeof input === 'string' ? 'Notice' : (input.title ?? 'Notice'),
    body,
    confirmLabel: 'OK',
    cancelLabel: 'Close',
    tone: 'primary',
  };
  return new Promise<void>((resolve) => {
    const detail: ConfirmDialogEventDetail = {
      request,
      resolve: () => resolve(),
      handled: false,
    };
    window.dispatchEvent(
      new CustomEvent<ConfirmDialogEventDetail>(CONFIRM_DIALOG_EVENT, { detail }),
    );
    if (!detail.handled) {
      if (typeof window.alert === 'function') window.alert(body);
      resolve();
    }
  });
}
