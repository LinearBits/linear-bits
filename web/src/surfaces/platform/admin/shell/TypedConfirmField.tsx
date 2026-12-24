import { inputCls } from '@admin/shell/forms/adminFormUi';

/** The box in a confirm dialog that unlocks its action. Enter runs it; the dialog refuses while locked. */
export function TypedConfirmField({
  phrase,
  value,
  onChange,
  onSubmit,
  disabled,
}: {
  phrase: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled: boolean;
}) {
  return (
    <form
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        // React carries this through the portal to a form around the dialog.
        event.stopPropagation();
        onSubmit();
      }}
    >
      <label className="mb-2 block space-y-1.5 text-xs text-ink2">
        Type <code className="break-all font-mono font-medium text-ink">{phrase}</code> to confirm
        <input
          className={inputCls}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
        />
      </label>
    </form>
  );
}
