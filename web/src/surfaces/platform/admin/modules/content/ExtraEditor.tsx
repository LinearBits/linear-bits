import { useMemo, useState } from 'react';
import { Field, btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

interface ExtraEditorProps {
  value: string;
  error: string | null;
  onChange: (raw: string) => void;
  /** View-only operators can still switch tabs to read every key. */
  readOnly?: boolean;
}

type ExtraShape = {
  wires?: unknown;
  codePieces?: unknown;
  [key: string]: unknown;
};

function parseExtra(raw: string): { data: ExtraShape | null; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { data: null, error: null };
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, error: 'Extra must be a JSON object' };
    }
    return { data: parsed as ExtraShape, error: null };
  } catch {
    return { data: null, error: 'Invalid JSON — fix before saving' };
  }
}

function listToLines(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join('\n');
}

function linesToList(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function sameList(left: string[], right: unknown): boolean {
  if (!Array.isArray(right)) return left.length === 0;
  return left.length === right.length && left.every((entry, i) => entry === right[i]);
}

/**
 * A list holding objects cannot survive the line editor — `listToLines` prints
 * them as JSON and `linesToList` reads them back as plain strings, rewriting the
 * entries. Those keys stay read-only here and are edited in the JSON tab.
 */
function isStructuredList(value: unknown): boolean {
  return Array.isArray(value) && value.some((item) => typeof item !== 'string');
}

const STRUCTURED_HINT = 'Holds structured entries — edit this key in the JSON tab.';

/**
 * One-entry-per-line editor over a string list. It keeps the operator's own text:
 * deriving the textarea from the normalized list trimmed and dropped every blank
 * line on each keystroke, so Enter (and a trailing space) vanished and a second
 * entry could not be typed at all.
 */
function LinesField({
  label,
  list,
  placeholder,
  disabled,
  onList,
}: {
  label: string;
  list: unknown;
  placeholder: string;
  disabled: boolean;
  onList: (next: string[]) => void;
}) {
  const [text, setText] = useState(() => listToLines(list));
  // Adopt an outside change (JSON tab, reload, save echo) only when it differs
  // from what the local text already means.
  const shown = sameList(linesToList(text), list) ? text : listToLines(list);
  const structured = isStructuredList(list);
  return (
    <Field label={label} {...(structured ? { hint: STRUCTURED_HINT } : {})}>
      <textarea
        className={cn(inputCls, 'min-h-[72px] font-mono')}
        value={shown}
        onChange={(e) => {
          setText(e.target.value);
          onList(linesToList(e.target.value));
        }}
        placeholder={placeholder}
        spellCheck={false}
        disabled={disabled || structured}
      />
    </Field>
  );
}

/** Structured + JSON editor for problems.extra (wires, code pieces, etc.). */
export function ExtraEditor({ value, error, onChange, readOnly = false }: ExtraEditorProps) {
  const [mode, setMode] = useState<'fields' | 'json'>('fields');
  const parsed = useMemo(() => parseExtra(value), [value]);
  const displayError = error ?? parsed.error;

  const updateFields = (patch: Partial<ExtraShape>) => {
    const base = parsed.data ?? {};
    const next = { ...base, ...patch };
    // Drop empty arrays so we don't persist noise.
    if (Array.isArray(next.wires) && next.wires.length === 0) delete next.wires;
    if (Array.isArray(next.codePieces) && next.codePieces.length === 0) delete next.codePieces;
    onChange(JSON.stringify(next, null, 2));
  };

  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-ink">Extra</h4>
        <div className="flex gap-1" role="group" aria-label="Extra editor mode">
          {(['fields', 'json'] as const).map((tab) => (
            <button
              tabIndex={0}
              key={tab}
              type="button"
              aria-pressed={mode === tab}
              className={cn(btnCls, mode === tab && 'border-accent text-accent')}
              onClick={() => setMode(tab)}
            >
              {tab === 'fields' ? 'Fields' : 'JSON'}
            </button>
          ))}
        </div>
      </div>

      {mode === 'fields' ? (
        <div className="space-y-2">
          {parsed.error && value.trim() ? (
            <p className="text-xs text-bad">
              JSON is invalid — switch to the JSON tab to fix it before editing fields.
            </p>
          ) : (
            <>
              <LinesField
                label="Wires (one per line)"
                list={parsed.data?.wires}
                placeholder={'signalA\nsignalB'}
                disabled={readOnly}
                onList={(wires) => updateFields({ wires })}
              />
              <LinesField
                label="Code pieces (one per line)"
                list={parsed.data?.codePieces}
                placeholder={'snippet one\nsnippet two'}
                disabled={readOnly}
                onList={(codePieces) => updateFields({ codePieces })}
              />
              <p className="text-[11px] text-ink3">
                Other keys are kept when editing fields. Use JSON for nested objects.
              </p>
            </>
          )}
        </div>
      ) : (
        <Field label='problems.extra ({ "wires": …, "codePieces": … })'>
          <textarea
            className={cn(inputCls, 'min-h-[120px] font-mono', displayError && 'border-bad')}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="{}"
            spellCheck={false}
            readOnly={readOnly}
          />
        </Field>
      )}

      {displayError ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {displayError}
        </p>
      ) : null}
      {readOnly ? null : (
        <p className="mt-2 text-[11px] text-ink3">Saving an empty value clears the stored extra.</p>
      )}
    </div>
  );
}
