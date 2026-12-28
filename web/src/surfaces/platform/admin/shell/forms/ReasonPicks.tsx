import { cn } from '@linearbits/shared/ui/cn';

/**
 * Put a ready reason in the field. Words the operator typed stay: the ready one
 * goes after them, and only another ready reason is replaced.
 */
export function applyReadyReason(
  current: string,
  pick: string,
  ready: readonly string[],
  maxLength: number,
): string {
  const typed = current.trim();
  if (!typed || ready.includes(typed)) return pick.slice(0, maxLength);
  if (typed.includes(pick)) return current;
  const joined = `${/[.!?]$/.test(typed) ? typed : `${typed}.`} ${pick}`;
  return joined.length > maxLength ? current : joined;
}

/** Ready answers under a free-text reason. They only fill the field; nothing is sent. */
export function ReasonPicks({
  label = 'Ready reasons',
  reasons,
  value,
  maxLength = 500,
  disabled = false,
  onPick,
  className,
}: {
  label?: string;
  reasons: readonly string[];
  value: string;
  maxLength?: number;
  disabled?: boolean;
  onPick: (value: string) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1', className)}>
      {reasons.map((reason) => {
        const used = value.includes(reason);
        return (
          <button
            tabIndex={disabled ? -1 : 0}
            key={reason}
            type="button"
            disabled={disabled}
            aria-pressed={used}
            onClick={() => onPick(applyReadyReason(value, reason, reasons, maxLength))}
            className={cn(
              'inline-flex min-h-6 max-w-full items-center rounded-full border px-2 py-0.5 text-start text-[12px] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:px-3',
              used
                ? 'border-accent bg-accent/12 text-ink'
                : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
            )}
          >
            {reason}
          </button>
        );
      })}
    </div>
  );
}
