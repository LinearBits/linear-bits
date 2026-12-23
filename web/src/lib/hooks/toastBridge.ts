import { setBlockEditorToastPush } from '@linearbits/block-editor/toast';
import { setDraftEditorToastPush } from '@linearbits/draft-editor/toast';

export type AppToastTone = 'info' | 'good' | 'bad';

type AppToastPush = (message: string, tone?: AppToastTone) => void;

const APP_TOAST_EVENT = 'linear-pad:app-toast';

/** Shell registers the live toast stack. Store code can announce without importing shell. */
export function setAppToastPush(push: AppToastPush | null): (() => void) | void {
  setDraftEditorToastPush(push);
  setBlockEditorToastPush(push);
  if (!push || typeof window === 'undefined') return;
  const onToast = (event: Event) => {
    const detail = (event as CustomEvent<{ message: string; tone?: AppToastTone }>).detail;
    if (detail && typeof detail.message === 'string') {
      push(detail.message, detail.tone);
    }
  };
  window.addEventListener(APP_TOAST_EVENT, onToast);
  return () => {
    window.removeEventListener(APP_TOAST_EVENT, onToast);
  };
}

export function pushAppToast(message: string, tone?: AppToastTone): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(APP_TOAST_EVENT, { detail: { message, tone } }));
}
