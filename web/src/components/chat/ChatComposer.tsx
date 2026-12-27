import { useRef } from 'react';
import { SendIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string | undefined;
  sendLabel?: string | undefined;
  maxLength?: number | undefined;
  className?: string | undefined;
  inputClassName?: string | undefined;
  buttonClassName?: string | undefined;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  placeholder = 'Message…',
  sendLabel = 'Send',
  maxLength = 240,
  className,
  inputClassName,
  buttonClassName,
}: ChatComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nearLimit = value.length >= Math.floor(maxLength * 0.75);
  const atWarningLimit = value.length >= Math.floor(maxLength * 0.9);

  return (
    <div className={cn('chat-composer flex items-center gap-1.5', className)}>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
        onKeyDown={(e) => {
          // The Enter that confirms an IME candidate belongs to the composition.
          // Safari fires it after compositionend, so only keyCode 229 marks it.
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          // Mirror the disabled Send button: a blank Enter sends nothing.
          if (e.key === 'Enter' && value.trim()) onSubmit();
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        aria-keyshortcuts="Enter"
        maxLength={maxLength}
        className={cn(
          'min-w-0 flex-1 border border-edge bg-panel2 px-3 py-2 text-sm font-medium text-ink shadow-sm outline-none transition placeholder:text-ink3 focus:border-accent focus:ring-2 focus:ring-accent/25',
          'chat-composer__input',
          inputClassName,
        )}
      />
      {nearLimit ? (
        <span
          className={cn(
            'shrink-0 font-mono text-[10px] tabular-nums',
            atWarningLimit ? 'text-warn' : 'text-ink3',
          )}
          aria-live="polite"
        >
          {value.length}/{maxLength}
        </span>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          onSubmit();
          // Sending empties the field, which disables this button under the focus.
          inputRef.current?.focus();
        }}
        disabled={!value.trim()}
        title={`${sendLabel} (Enter)`}
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-[var(--accent-contrast)] shadow-theme-xs transition-all active:scale-95 hover:opacity-90 disabled:pointer-events-none disabled:opacity-40',
          'chat-composer__send',
          buttonClassName,
        )}
        aria-label={sendLabel}
      >
        <SendIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
