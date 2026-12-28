import { useRef, useState } from 'react';
import { SmilePlusIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { usePopoverDismiss } from '@linearbits/shared/ui/usePopoverDismiss';
import { CHAT_REACTIONS } from './reactions';

export interface ReactionPickerProps {
  onPick: (emoji: string) => void;
  label: string;
  reactions?: readonly string[] | undefined;
}

/** Compact emoji grid that opens on hover or tap. */
export function ReactionPicker({ onPick, label, reactions = CHAT_REACTIONS }: ReactionPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  usePopoverDismiss(rootRef, open, () => setOpen(false));

  const pick = (emoji: string) => {
    onPick(emoji);
    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className="reaction-picker relative shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          focusRing,
          'grid h-9 w-9 touch-manipulation place-items-center rounded-full border border-edge bg-panel/75 text-ink3 shadow-sm transition hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          'reaction-picker__trigger',
          'hover:border-[var(--eg-brand-line)] hover:bg-panel hover:text-[var(--eg-brand-ink)]',
          open &&
            'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)]',
        )}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <SmilePlusIcon aria-hidden="true" className="h-4 w-4" />
      </button>

      {open ? (
        <div
          className={cn(
            'absolute bottom-[calc(100%+8px)] start-0 z-50 w-[10.5rem]',
            'rounded-2xl border border-edge bg-[var(--surface-glass)] p-1.5 shadow-[0_20px_58px_rgba(15,23,42,0.18)] backdrop-blur-xl',
            'animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none',
            'reaction-picker__panel',
          )}
          role="menu"
        >
          <div className="reaction-picker__grid grid grid-cols-6 gap-px">
            {reactions.map((emoji) => (
              <button
                tabIndex={0}
                key={emoji}
                type="button"
                role="menuitem"
                onClick={() => pick(emoji)}
                className={cn(
                  focusRing,
                  'grid h-7 w-7 touch-manipulation place-items-center rounded-xl text-[length:var(--fs-title)] leading-none transition motion-reduce:transition-none',
                  'hover:-translate-y-0.5 hover:bg-[var(--eg-brand-soft)] active:scale-95 motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100',
                  'reaction-picker__emoji',
                )}
                aria-label={`${label}: ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
