import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2Icon } from 'lucide-react';

/**
 * Two-step remove for shared study content. One click used to delete a
 * card, agenda step or problem for the whole room with no way back; the
 * first click now arms the button and the second confirms. It disarms on
 * its own after a few seconds or when focus leaves.
 */
export function StudyConfirmRemove({
  label,
  onConfirm,
  className,
  children,
}: {
  label: string;
  onConfirm: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const group = useRef<HTMLSpanElement>(null);
  const wasArmed = useRef(false);

  useEffect(() => {
    if (!armed) return;
    timer.current = window.setTimeout(() => setArmed(false), 4000);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [armed]);

  // Swapping the button for the confirm pair (and back) unmounted whatever had
  // focus, dropping a keyboard user on the page: Keep takes it when armed (the
  // safe choice), and the trigger gets it back when the pair goes away.
  useEffect(() => {
    if (armed) {
      wasArmed.current = true;
      keep.current?.focus();
      return;
    }
    if (!wasArmed.current) return;
    wasArmed.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) trigger.current?.focus();
  }, [armed]);

  if (armed) {
    return (
      <span
        ref={group}
        className="study-confirm-remove"
        role="group"
        aria-label={`Confirm: ${label}`}
        onBlur={(event) => {
          // Focus left the pair for something else on the page: disarm.
          const next = event.relatedTarget as Node | null;
          if (next && !group.current?.contains(next)) setArmed(false);
        }}
      >
        <button
          tabIndex={0}
          type="button"
          className="study-confirm-remove__yes"
          onClick={() => {
            setArmed(false);
            onConfirm();
          }}
          aria-label={`Confirm: ${label}`}
        >
          Remove
        </button>
        <button
          tabIndex={0}
          ref={keep}
          type="button"
          className="study-confirm-remove__no"
          onClick={() => setArmed(false)}
          aria-label="Keep it"
        >
          Keep
        </button>
      </span>
    );
  }

  return (
    <button
      tabIndex={0}
      ref={trigger}
      type="button"
      className={className}
      onClick={() => setArmed(true)}
      aria-label={label}
      title={label}
    >
      {children ?? <Trash2Icon size={14} />}
    </button>
  );
}
