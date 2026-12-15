import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

/**
 * The four stops a ticket passes through. `triaged` reads as the first stop —
 * a reporter does not care that it was sorted, only that it was seen. Declined
 * and merged replace the last stop: they are endings, not detours.
 */
const PROGRESS_STEPS = ['Received', 'Planned', 'In progress', 'Resolved'] as const;

function progressOf(status: string): { at: number; terminal?: string } {
  switch (status) {
    case 'planned':
      return { at: 1 };
    case 'in_progress':
      return { at: 2 };
    case 'resolved':
      return { at: 3 };
    case 'declined':
      return { at: 3, terminal: 'Not planned' };
    case 'duplicate':
      return { at: 3, terminal: 'Merged' };
    default:
      return { at: 0 };
  }
}

export function TicketProgress({ status }: { status: string }) {
  const { at, terminal } = progressOf(status);
  return (
    <ol className="mt-3 flex items-start gap-1.5" aria-label="Progress">
      {PROGRESS_STEPS.map((step, index) => {
        const last = index === PROGRESS_STEPS.length - 1;
        const label = last && terminal ? terminal : step;
        // A declined or merged ticket never passed through planned/in progress.
        const skipped = Boolean(terminal) && index > 0 && !last;
        const state = index === at ? 'current' : skipped ? 'skipped' : index < at ? 'done' : 'todo';
        return (
          <li
            key={step}
            className={cn(
              'flex min-w-0 flex-1 flex-col gap-1',
              chromeText.tight,
              state === 'current'
                ? terminal
                  ? 'font-semibold text-ink2'
                  : 'font-semibold text-accent'
                : state === 'done'
                  ? 'text-ink2'
                  : 'text-ink3',
              state === 'skipped' && 'opacity-50',
            )}
            data-state={state}
            {...(index === at ? { 'aria-current': 'step' as const } : {})}
          >
            <span
              aria-hidden="true"
              className={cn(
                'h-1 rounded-sm transition-colors duration-200',
                state === 'current'
                  ? terminal
                    ? 'bg-ink3'
                    : 'bg-accent'
                  : state === 'done'
                    ? 'bg-accent/70'
                    : 'bg-edge/80',
              )}
            />
            <span className="text-pretty [overflow-wrap:anywhere]">{label}</span>
            {state === 'done' ? <span className="sr-only"> (done)</span> : null}
            {state === 'skipped' ? <span className="sr-only"> (skipped)</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
