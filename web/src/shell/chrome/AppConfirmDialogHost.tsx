import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  CONFIRM_DIALOG_EVENT,
  type ConfirmDialogEventDetail,
} from '@/lib/chrome/confirmDialogStore';

const ConfirmDialog = lazy(() =>
  import('@linearbits/sdk/ui').then((m) => ({ default: m.ConfirmDialog })),
);
const TextConfirmDialog = lazy(() =>
  import('@linearbits/sdk/ui').then((m) => ({ default: m.TextConfirmDialog })),
);
const requestKeys = new WeakMap<ConfirmDialogEventDetail, number>();
let nextRequestKey = 0;

function requestKey(detail: ConfirmDialogEventDetail): number {
  const known = requestKeys.get(detail);
  if (known !== undefined) return known;
  nextRequestKey += 1;
  requestKeys.set(detail, nextRequestKey);
  return nextRequestKey;
}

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

  const waiting = useRef(queue);
  useEffect(() => {
    waiting.current = queue;
  }, [queue]);
  useEffect(
    () => () => {
      for (const detail of waiting.current) detail.resolve(false);
    },
    [],
  );

  const settle = useCallback((accepted: boolean) => {
    setQueue((prev) => {
      const [first, ...rest] = prev;
      first?.resolve(accepted);
      return rest;
    });
  }, []);

  const current = queue[0];
  if (!current) return null;
  const active = current.request;

  if ('confirmText' in active) {
    return (
      <Suspense fallback={null}>
        <TextConfirmDialog
          key={requestKey(current)}
          open
          title={active.title}
          description={active.body}
          confirmString={active.confirmText}
          confirmLabel={active.confirmLabel}
          cancelLabel={active.cancelLabel}
          variant={active.tone}
          onConfirm={() => settle(true)}
          onClose={() => settle(false)}
        />
      </Suspense>
    );
  }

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
