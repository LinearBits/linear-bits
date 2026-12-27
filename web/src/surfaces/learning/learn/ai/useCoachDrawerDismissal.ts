import { useEffect } from 'react';
import { isAppQuestionOpen } from '@/lib/chrome/confirmDialogStore';
import { isImeComposing } from '@/lib/utils/keyboard';
import { closeAiCoachDrawer } from '@/store/study/aiCoachDrawerStore';

/** Escape closes the open drawer, and focus goes back to what opened it. */
export function useCoachDrawerDismissal(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    return () => {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isImeComposing(event) || isAppQuestionOpen()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAiCoachDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);
}
