import { setBlockEditorToastPush } from '@linearbits/block-editor/toast';
import { setDraftEditorToastPush } from '@linearbits/draft-editor/toast';

export type AppToastTone = 'info' | 'good' | 'bad';

type AppToastPush = (message: string, tone?: AppToastTone) => void;

let pushToast: AppToastPush = () => {};

/** Shell registers the live toast stack. Store code can announce without importing shell. */
export function setAppToastPush(push: AppToastPush | null): void {
  pushToast = push ?? (() => {});
  setDraftEditorToastPush(push);
  setBlockEditorToastPush(push);
}

export function pushAppToast(message: string, tone?: AppToastTone): void {
  pushToast(message, tone);
}
