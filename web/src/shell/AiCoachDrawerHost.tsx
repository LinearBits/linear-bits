import { lazy, Suspense, useEffect, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import {
  closeAiCoachDrawer,
  toggleAiCoachDrawer,
  useAiCoachDrawerState,
} from '@/store/study/aiCoachDrawerStore';

const AiCoachDrawer = lazy(() =>
  import('@/surfaces/learning/learn/ai/AiCoachDrawer').then((m) => ({ default: m.AiCoachDrawer })),
);

const CARD_BUTTON = 'rounded border border-edge px-2 py-1 text-ink2 hover:bg-panel2 hover:text-ink';

function CoachUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="fixed bottom-4 end-4 z-[var(--z-modal,100)] w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-edge bg-panel p-3 text-xs text-ink shadow-lg"
    >
      <p>AI Coach stopped working. If trying again does not help, reload the page.</p>
      <div className="mt-2 flex gap-2">
        <button tabIndex={0} type="button" className={CARD_BUTTON} onClick={onRetry}>
          Try again
        </button>
        <button
          tabIndex={0}
          type="button"
          className={CARD_BUTTON}
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
        <button tabIndex={0} type="button" className={CARD_BUTTON} onClick={closeAiCoachDrawer}>
          Close
        </button>
      </div>
    </div>
  );
}

/** Global Cmd/Ctrl+J shortcut and lazy mount for the platform-wide AI Coach drawer. */
export function AiCoachDrawerHost({ disabled }: { disabled: boolean }) {
  const coachDrawer = useAiCoachDrawerState();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (disabled) return;
    const onShortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'j' &&
        !event.shiftKey &&
        !event.altKey
      ) {
        event.preventDefault();
        toggleAiCoachDrawer();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [disabled]);

  if (disabled || !coachDrawer.everOpened) return null;
  return (
    <ErrorBoundary
      label="ai-coach-drawer"
      resetKey={attempt}
      fallback={
        coachDrawer.open ? <CoachUnavailable onRetry={() => setAttempt((n) => n + 1)} /> : null
      }
    >
      <Suspense fallback={null}>
        <AiCoachDrawer />
      </Suspense>
    </ErrorBoundary>
  );
}
