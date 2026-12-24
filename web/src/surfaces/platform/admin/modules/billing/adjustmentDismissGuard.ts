import { requestConfirm } from '@/lib/chrome/confirmDialogStore';

export const DEFAULT_ADJUSTMENT_AMOUNT = '10';

/** A balance panel stays open while its movement is sent, and asks before dropping a typed one. */
export function adjustmentDismissGuard(form: { busy: boolean; amount: string; reason: string }) {
  return (): boolean | Promise<boolean> => {
    if (form.busy) return false;
    if (form.amount === DEFAULT_ADJUSTMENT_AMOUNT && !form.reason.trim()) return true;
    return requestConfirm({
      title: 'Discard this adjustment?',
      body: 'The amount and reason you entered have not been applied.',
      confirmLabel: 'Discard',
      tone: 'danger',
    });
  };
}
