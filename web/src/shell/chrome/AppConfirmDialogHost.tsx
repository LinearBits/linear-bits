import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  CONFIRM_DIALOG_EVENT,
  CONFIRM_DIALOG_QUERY,
  type ConfirmDialogEventDetail,
} from '@/lib/chrome/confirmDialogStore';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';

const ConfirmDialog = lazy(() =>
  import('@linearbits/sdk/ui').then((m) => ({ default: m.ConfirmDialog })),
);
const TextConfirmDialog = lazy(() =>
  import('@linearbits/sdk/ui').then((m) => ({ default: m.TextConfirmDialog })),
);

interface WaitingQuestion {
  readonly id: number;
  readonly detail: ConfirmDialogEventDetail;
}

export function AppConfirmDialogHost() {
  const [queue, setQueue] = useState<readonly WaitingQuestion[]>([]);
  const waiting = useRef(queue);
  const lastId = useRef(0);

  const show = useCallback((next: readonly WaitingQuestion[]) => {
    waiting.current = next;
    setQueue(next);
  }, []);

  const settle = useCallback(
    (id: number, accepted: boolean) => {
      const [first, ...rest] = waiting.current;
      if (first?.id !== id) return;
      show(rest);
      first.detail.resolve(accepted);
    },
    [show],
  );

  useEffect(() => {
    const refuseAll = () => {
      const refused = waiting.current;
      show([]);
      for (const { detail } of refused) detail.resolve(false);
    };
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<ConfirmDialogEventDetail>).detail;
      if (!detail || detail.handled) return;
      detail.handled = true;
      lastId.current += 1;
      show([...waiting.current, { id: lastId.current, detail }]);
    };
    const onQuery = (event: Event) => {
      if (waiting.current.length > 0) event.preventDefault();
    };
    let { departureCount } = currentAccountSession();
    // The next account must not answer for the one that left.
    const stopSession = subscribeAccountSession(() => {
      if (currentAccountSession().departureCount === departureCount) return;
      ({ departureCount } = currentAccountSession());
      refuseAll();
    });
    window.addEventListener(CONFIRM_DIALOG_EVENT, onRequest);
    window.addEventListener(CONFIRM_DIALOG_QUERY, onQuery);
    return () => {
      stopSession();
      window.removeEventListener(CONFIRM_DIALOG_EVENT, onRequest);
      window.removeEventListener(CONFIRM_DIALOG_QUERY, onQuery);
      refuseAll();
    };
  }, [show]);

  const current = queue[0];
  if (!current) return null;
  const { id } = current;
  const active = current.detail.request;

  if ('confirmText' in active) {
    return (
      <Suspense fallback={null}>
        <TextConfirmDialog
          key={id}
          open
          title={active.title}
          description={active.body}
          confirmString={active.confirmText}
          confirmLabel={active.confirmLabel}
          cancelLabel={active.cancelLabel}
          variant={active.tone}
          onConfirm={() => settle(id, true)}
          onClose={() => settle(id, false)}
        />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={null}>
      <ConfirmDialog
        key={id}
        open
        title={active.title}
        body={active.body}
        confirmLabel={active.confirmLabel}
        cancelLabel={active.kind === 'alert' ? undefined : active.cancelLabel}
        tone={active.tone}
        onConfirm={() => settle(id, true)}
        onClose={() => settle(id, false)}
      />
    </Suspense>
  );
}
