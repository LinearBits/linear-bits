import { useRef, useState } from 'react';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';

export function LedgerSearchBox({
  label,
  value,
  placeholder,
  onSubmit,
}: {
  label: string;
  value: string;
  placeholder: string;
  onSubmit: (value: string) => void;
}) {
  const searchInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  return (
    <form
      className="flex min-w-0 flex-[1_1_15rem] flex-wrap items-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(draft.trim());
      }}
    >
      <Field label={label} className="min-w-0 flex-[1_1_8rem]">
        <input
          ref={searchInput}
          className={inputCls}
          type="search"
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
        />
      </Field>
      <button tabIndex={0} type="submit" className={primaryBtnCls}>
        Search
      </button>
      {draft || value ? (
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => {
            searchInput.current?.focus();
            setDraft('');
            if (value) onSubmit('');
          }}
        >
          Clear
        </button>
      ) : null}
      {draft.trim() !== value && (
        <p className="basis-full text-[11px] text-ink3 [overflow-wrap:anywhere]">
          {value ? `Current search for ${value}` : 'Search pending'} · Press Enter to apply
        </p>
      )}
    </form>
  );
}
