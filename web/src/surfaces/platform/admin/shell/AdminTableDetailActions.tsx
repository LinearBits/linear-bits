import { useSyncExternalStore, type ReactNode } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { btnCls } from '@admin/shell/forms/adminFormUi';

type RenderSignal = {
  emit: () => void;
  subscribe: (listener: () => void) => () => void;
  version: () => number;
};

export function createRenderSignal(): RenderSignal {
  let version = 0;
  const listeners = new Set<() => void>();
  return {
    emit: () => {
      version += 1;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };
}

export function LiveDetailActions({
  signal,
  render,
}: {
  signal: RenderSignal;
  render: () => ReactNode;
}) {
  useSyncExternalStore(signal.subscribe, signal.version, signal.version);
  return <>{render()}</>;
}

export function CopyRowButton({ row }: { row: unknown }) {
  const { copied, copy, reset } = useCopyFeedback(1500);
  return (
    <button
      tabIndex={0}
      type="button"
      className={btnCls}
      onClick={() => {
        let text = '';
        try {
          text = JSON.stringify(row, null, 2);
        } catch {
          text = String(row);
        }
        // One timer per button: a repeat click restarts it instead of being
        // cleared early by the first click's, and none fires after unmount.
        void copy(text).then((ok) => {
          if (!ok) reset();
        });
      }}
    >
      {copied ? (
        <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {copied ? 'Copied' : 'Copy as JSON'}
    </button>
  );
}
