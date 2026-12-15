export type DraftEditorToastTone = 'info' | 'good' | 'bad';

export type DraftEditorToastPush = (message: string, tone?: DraftEditorToastTone) => void;

let pushToast: DraftEditorToastPush = () => {};

/** Register a host toast handler for link/image validation feedback. */
export function setDraftEditorToastPush(push: DraftEditorToastPush | null): void {
  pushToast = push ?? (() => {});
}

export function pushAppToast(message: string, tone?: DraftEditorToastTone): void {
  pushToast(message, tone);
}
