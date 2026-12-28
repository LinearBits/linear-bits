/** The name field and error banner shared by the lobby and the open-game sheet. */
import { useId } from 'react';
import { AlertCircleIcon } from 'lucide-react';
import { Avatar } from '../../design/components/Avatar';

const NAME_MAX = 24;

/** Your player name beside the avatar it will wear; Enter submits when `onSubmit` is set. */
export function NameField({
  name,
  onChange,
  label,
  onSubmit,
}: {
  name: string;
  onChange: (name: string) => void;
  label: string;
  onSubmit?: (() => void) | undefined;
}) {
  const trimmed = name.trim();
  const inputId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink2">
        {label}
      </label>
      <div className="flex items-center gap-2.5 rounded-md border border-edge bg-panel px-2 py-1 pe-3 shadow-sm focus-within:border-[var(--eg-brand)] focus-within:ring-2 focus-within:ring-[var(--eg-brand-line)]">
        {trimmed ? (
          <Avatar seed={trimmed} name={trimmed} size={38} />
        ) : (
          <div
            aria-hidden="true"
            className="h-[38px] w-[38px] shrink-0 rounded-full border-2 border-dashed border-edge2 bg-panel/70"
          />
        )}
        <input
          id={inputId}
          value={name}
          onChange={(e) => onChange(e.target.value.slice(0, NAME_MAX))}
          onKeyDown={
            onSubmit
              ? (e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  onSubmit();
                }
              : undefined
          }
          enterKeyHint={onSubmit ? 'go' : undefined}
          placeholder={label}
          aria-label={label}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base font-medium text-ink outline-none placeholder:font-semibold placeholder:text-ink3"
          autoComplete="given-name"
        />
      </div>
    </div>
  );
}

/** Why a room could not be opened or joined. */
export function LobbyError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-bad/30 bg-badbg p-2.5 text-xs font-semibold text-bad shadow-sm"
    >
      <AlertCircleIcon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
