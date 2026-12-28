/**
 * The one chip every feedback panel draws, tinted by a tone from
 * {@link ./feedbackPresentation}.
 *
 * `onClick` is what separates a label from a filter: the pulse's chips narrow
 * the inbox and must be real buttons with `aria-pressed`, while the same chip in
 * a table row is text and must not be tabbable. One component with one optional
 * handler keeps the two from drifting apart visually.
 */
import type { ReactNode } from 'react';
import { cn } from '@linearbits/shared/ui/cn';

export function Chip({
  tone,
  active,
  onClick,
  title,
  children,
}: {
  tone: string;
  active?: boolean;
  onClick?: () => void;
  title?: string;
  children: ReactNode;
}) {
  const className =
    'inline-flex min-h-5 min-w-0 max-w-full items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-tight [overflow-wrap:anywhere]';
  const style = {
    borderColor: `color-mix(in srgb, ${tone} ${active ? 85 : 45}%, transparent)`,
    background: `color-mix(in srgb, ${tone} ${active ? 30 : 14}%, transparent)`,
    color: tone,
  };
  if (!onClick) {
    return (
      <span className={className} style={style} title={title}>
        {children}
      </span>
    );
  }
  return (
    <button
      tabIndex={0}
      type="button"
      aria-pressed={Boolean(active)}
      className={cn(
        className,
        'transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
      )}
      style={style}
      title={title}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
