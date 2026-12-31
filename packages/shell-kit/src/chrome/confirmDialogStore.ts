interface ConfirmDialogRequest {
  readonly kind: 'confirm' | 'alert';
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly tone: 'danger' | 'primary';
  readonly confirmText?: string | null | undefined;
}

export interface ConfirmOptions {
  readonly title?: string;
  readonly body: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly tone?: 'danger' | 'primary';
  readonly confirmText?: string | null | undefined;
}

export interface ConfirmDialogEventDetail {
  readonly request: ConfirmDialogRequest;
  readonly resolve: (accepted: boolean) => void;
  handled: boolean;
}

export const CONFIRM_DIALOG_EVENT = 'linearbits:confirm-dialog';
export const CONFIRM_DIALOG_QUERY = 'linearbits:confirm-dialog-open';

export function isAppQuestionOpen(): boolean {
  if (typeof window === 'undefined') return false;
  return !window.dispatchEvent(new CustomEvent(CONFIRM_DIALOG_QUERY, { cancelable: true }));
}

function ask(request: ConfirmDialogRequest, resolve: (accepted: boolean) => void): boolean {
  const detail: ConfirmDialogEventDetail = { request, resolve, handled: false };
  window.dispatchEvent(new CustomEvent<ConfirmDialogEventDetail>(CONFIRM_DIALOG_EVENT, { detail }));
  return detail.handled;
}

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
    ...(typeof input !== 'string' && 'confirmText' in input
      ? { confirmText: input.confirmText }
      : {}),
  };
  return new Promise<boolean>((resolve) => {
    if (!ask(request, resolve)) {
      const canAsk = !('confirmText' in request) && typeof window.confirm === 'function';
      resolve(canAsk ? window.confirm(body) : false);
    }
  });
}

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
    if (!ask(request, () => resolve())) {
      if (typeof window.alert === 'function') window.alert(body);
      resolve();
    }
  });
}
