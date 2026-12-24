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
  /** Typed before the button unlocks, for a loss nobody can undo. Passing it blank still asks. */
  readonly confirmText?: string | null | undefined;
}

export interface ConfirmDialogEventDetail {
  readonly request: ConfirmDialogRequest;
  readonly resolve: (accepted: boolean) => void;
  handled: boolean;
}

export const CONFIRM_DIALOG_EVENT = 'linearbits:confirm-dialog';

let openQuestions = 0;

/** True while the app's own dialog is up, so Escape belongs to it and not to the panel below. */
export function isAppQuestionOpen(): boolean {
  return openQuestions > 0;
}

function ask(request: ConfirmDialogRequest, answer: (accepted: boolean) => void): boolean {
  let settled = false;
  const detail: ConfirmDialogEventDetail = {
    request,
    resolve: (accepted) => {
      if (settled) return;
      settled = true;
      openQuestions -= 1;
      answer(accepted);
    },
    handled: false,
  };
  openQuestions += 1;
  window.dispatchEvent(new CustomEvent<ConfirmDialogEventDetail>(CONFIRM_DIALOG_EVENT, { detail }));
  if (!detail.handled) {
    settled = true;
    openQuestions -= 1;
  }
  return detail.handled;
}

/**
 * Opens the app's accessible focus-trapped ConfirmDialog when mounted in the
 * shell, falling back to `window.confirm` only in isolated test harnesses that
 * do not mount `AppConfirmDialogHost`. `window.confirm` cannot ask for typing,
 * so a typed question without the host is a no.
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
    if (!ask(request, () => resolve())) {
      if (typeof window.alert === 'function') window.alert(body);
      resolve();
    }
  });
}
