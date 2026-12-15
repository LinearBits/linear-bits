import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/shared/formControls';
import { Notice } from '@linearbits/design/components';

/** Shown when interview features degrade to relay-only (no Postgres backend). */
export function SoloFallbackBanner({
  message,
  title,
  onDismiss,
  onRetry,
}: {
  message: string;
  /** Overrides the solo-mode heading — a guest in the waiting room is not solo by choice. */
  title?: string | undefined;
  onDismiss: () => void;
  onRetry?: (() => void) | undefined;
}) {
  return (
    // Edits that stop saving, a removal or an ended interview must reach a
    // screen reader too, not only the eye.
    <div
      role="alert"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDismiss();
      }}
      className="pointer-events-auto fixed bottom-3 left-1/2 z-40 w-[min(100%-1.5rem,22rem)] -translate-x-1/2"
    >
      <Notice
        badge="Notice"
        badgeTone="warning"
        title={title ?? 'Running in solo mode'}
        description={message}
        onDismiss={onDismiss}
        actions={
          onRetry ? (
            <Button size="xs" variant="ghost" onClick={onRetry}>
              Retry
            </Button>
          ) : undefined
        }
        className="solo-fallback-banner shadow-lg"
        media={
          <div className="rounded-lg bg-warnbg p-2 text-warn">
            <AlertTriangle className="h-4 w-4" aria-hidden />
          </div>
        }
      />
    </div>
  );
}
