import { requestConfirm } from '@/lib/chrome/confirmDialogStore';

export const DEFAULT_ADJUSTMENT_AMOUNT = '10';

export function isAdjustmentTyped(form: { amount: string; reason: string }): boolean {
  return form.amount !== DEFAULT_ADJUSTMENT_AMOUNT || form.reason.trim() !== '';
}

/** A balance panel stays open while its movement is sent, and asks before dropping a typed one. */
export function adjustmentDismissGuard(form: { busy: boolean; amount: string; reason: string }) {
  return (): boolean | Promise<boolean> => {
    if (form.busy) return false;
    if (!isAdjustmentTyped(form)) return true;
    return requestConfirm({
      title: 'Discard this adjustment?',
      body: 'The amount and reason you entered have not been applied.',
      confirmLabel: 'Discard',
      tone: 'danger',
    });
  };
}
