import { lazy, Suspense, useEffect } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { toggleAiCoachDrawer, useAiCoachDrawerState } from '@/store/study/aiCoachDrawerStore';

const AiCoachDrawer = lazy(() =>
  import('@/surfaces/learning/learn/ai/AiCoachDrawer').then((m) => ({ default: m.AiCoachDrawer })),
);

/** Global Cmd/Ctrl+J shortcut and lazy mount for the platform-wide AI Coach drawer. */
export function AiCoachDrawerHost({ disabled }: { disabled: boolean }) {
  const coachDrawer = useAiCoachDrawerState();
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
    <ErrorBoundary label="ai-coach-drawer" fallback={null}>
      <Suspense fallback={null}>
        <AiCoachDrawer />
      </Suspense>
    </ErrorBoundary>
  );
}
