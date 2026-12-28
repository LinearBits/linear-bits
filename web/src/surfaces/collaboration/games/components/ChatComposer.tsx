import { SendIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';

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
  return (
    <div className={cn('chat-composer flex items-center gap-1.5', className)}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) onSubmit();
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className={cn(
          'min-w-0 flex-1 border border-edge bg-panel/75 px-3 py-2 text-sm font-medium text-ink shadow-sm outline-none transition placeholder:text-ink3 focus:border-[var(--eg-brand)] focus:ring-2 focus:ring-[var(--eg-brand-line)] motion-reduce:transition-none',
          'chat-composer__input',
          inputClassName,
        )}
      />
      <button
        tabIndex={0}
        type="button"
        onClick={onSubmit}
        disabled={!value.trim()}
        className={cn(
          focusRing,
          'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-bg shadow-sm transition hover:-translate-y-0.5 hover:bg-ink/85 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          'chat-composer__send',
          buttonClassName,
        )}
        aria-label={sendLabel}
      >
        <SendIcon aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
      </button>
    </div>
  );
}
