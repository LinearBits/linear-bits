import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  CONFIRM_DIALOG_EVENT,
  type ConfirmDialogEventDetail,
} from '@/lib/chrome/confirmDialogStore';

const ConfirmDialog = lazy(() =>
  import('@linearbits/sdk/ui').then((m) => ({ default: m.ConfirmDialog })),
);

export function AppConfirmDialogHost() {
  const [queue, setQueue] = useState<readonly ConfirmDialogEventDetail[]>([]);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<ConfirmDialogEventDetail>).detail;
      if (!detail || detail.handled) return;
      detail.handled = true;
      setQueue((prev) => [...prev, detail]);
    };
    window.addEventListener(CONFIRM_DIALOG_EVENT, onRequest);
    return () => window.removeEventListener(CONFIRM_DIALOG_EVENT, onRequest);
  }, []);

  const settle = useCallback((accepted: boolean) => {
    setQueue((prev) => {
      const [first, ...rest] = prev;
      first?.resolve(accepted);
      return rest;
    });
  }, []);

  const active = queue[0]?.request ?? null;
  if (!active) return null;

  return (
    <Suspense fallback={null}>
      <ConfirmDialog
        open
        title={active.title}
        body={active.body}
        confirmLabel={active.confirmLabel}
        cancelLabel={active.kind === 'alert' ? undefined : active.cancelLabel}
        tone={active.tone}
        onConfirm={() => settle(true)}
        onClose={() => settle(false)}
      />
    </Suspense>
  );
}
