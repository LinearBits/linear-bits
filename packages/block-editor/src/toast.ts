export type BlockEditorToastTone = 'info' | 'good' | 'bad';

export type BlockEditorToastPush = (message: string, tone?: BlockEditorToastTone) => void;

let pushToast: BlockEditorToastPush = () => {};

/** Register a host toast handler for embed/upload validation feedback. */
export function setBlockEditorToastPush(push: BlockEditorToastPush | null): void {
  pushToast = push ?? (() => {});
}

export function pushAppToast(message: string, tone?: BlockEditorToastTone): void {
  pushToast(message, tone);
}
