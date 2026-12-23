import { CheckIcon, CopyIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { btnCls } from '@admin/shell/forms/adminFormUi';

/** A compact copy action (button or icon-only) that copies one string and says so briefly. */
export function CopyTextButton({
  label,
  text,
  variant = 'button',
}: {
  label: string;
  text: string;
  variant?: 'button' | 'icon';
}) {
  const { copied, copy } = useCopyFeedback(1500);
  if (variant === 'icon') {
    return (
      <button
        type="button"
        tabIndex={0}
        aria-label={copied ? 'Copied' : label}
        title={copied ? 'Copied' : label}
        disabled={!text}
        className="grid size-6 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
        onClick={() => void copy(text)}
      >
        {copied ? (
          <CheckIcon className="h-3 w-3 text-good" aria-hidden="true" />
        ) : (
          <CopyIcon className="h-3 w-3" aria-hidden="true" />
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      tabIndex={0}
      className={btnCls}
      disabled={!text}
      onClick={() => void copy(text)}
    >
      {copied ? (
        <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {copied ? 'Copied' : label}
    </button>
  );
}
