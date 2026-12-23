import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { Field, inputCls, btnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import {
  BlockNotesEditor,
  blocksJsonFromPlain,
  plainTextFromBlocks,
} from '@linearbits/block-editor';
import { BLOCK_TYPES } from '@linearbits/block-editor/constants';
import { blocksFromJson } from '@linearbits/block-editor/serialize';

export type FaqItem = { question: string; answer: string };
export type FeatureItem = { title: string; body: string };

export function FaqEditor({
  items,
  onChange,
}: {
  items: FaqItem[];
  onChange: (items: FaqItem[]) => void;
}) {
  // FaqItem carries no stable id, and an index key let a remove rebind a focused
  // question/answer input to a different row's data. Synthesize one key per row,
  // kept in lockstep with add/remove (see AnimationsEditor.tsx for the same fix).
  const keysRef = useRef<string[]>(items.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== items.length) {
    keysRef.current = items.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div
          key={keysRef.current[index] ?? index}
          className="space-y-1 rounded-lg border border-edge p-2"
        >
          <Field label={`Question ${index + 1}`}>
            <input
              className={inputCls}
              value={item.question}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, question: e.target.value };
                onChange(next);
              }}
            />
          </Field>
          <Field label="Answer">
            <textarea
              className={inputCls}
              rows={2}
              value={item.answer}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, answer: e.target.value };
                onChange(next);
              }}
            />
          </Field>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-label={`Remove question ${index + 1}`}
            onClick={() => {
              keysRef.current = keysRef.current.filter((_, i) => i !== index);
              onChange(items.filter((_, i) => i !== index));
            }}
          >
            <Trash2Icon className="h-3 w-3" /> Remove
          </button>
        </div>
      ))}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() => {
          keysRef.current = [...keysRef.current, crypto.randomUUID()];
          onChange([...items, { question: '', answer: '' }]);
        }}
      >
        <PlusIcon className="h-3 w-3" /> Add question
      </button>
    </div>
  );
}

export function FeatureGridEditor({
  columns,
  items,
  onChange,
}: {
  columns: number;
  items: FeatureItem[];
  onChange: (columns: number, items: FeatureItem[]) => void;
}) {
  // Same fix as FaqEditor above: FeatureItem has no stable id, so an index key let
  // a remove rebind a focused title/body input to a different row's data.
  const keysRef = useRef<string[]>(items.map(() => crypto.randomUUID()));
  if (keysRef.current.length !== items.length) {
    keysRef.current = items.map((_, i) => keysRef.current[i] ?? crypto.randomUUID());
  }
  return (
    <div className="space-y-2">
      <Field label="Columns">
        <select
          className={inputCls}
          value={columns}
          onChange={(e) => onChange(Number(e.target.value), items)}
        >
          <option value={2}>2 columns</option>
          <option value={3}>3 columns</option>
        </select>
      </Field>
      {items.map((item, index) => (
        <div
          key={keysRef.current[index] ?? index}
          className="space-y-1 rounded-lg border border-edge p-2"
        >
          <Field label={`Feature ${index + 1} title`}>
            <input
              className={inputCls}
              value={item.title}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, title: e.target.value };
                onChange(columns, next);
              }}
            />
          </Field>
          <Field label="Body">
            <textarea
              className={inputCls}
              rows={2}
              value={item.body}
              onChange={(e) => {
                const next = [...items];
                next[index] = { ...item, body: e.target.value };
                onChange(columns, next);
              }}
            />
          </Field>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-label={`Remove feature ${index + 1}`}
            onClick={() => {
              keysRef.current = keysRef.current.filter((_, i) => i !== index);
              onChange(
                columns,
                items.filter((_, i) => i !== index),
              );
            }}
          >
            <Trash2Icon className="h-3 w-3" /> Remove
          </button>
        </div>
      ))}
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() => {
          keysRef.current = [...keysRef.current, crypto.randomUUID()];
          onChange(columns, [...items, { title: '', body: '' }]);
        }}
      >
        <PlusIcon className="h-3 w-3" /> Add feature
      </button>
    </div>
  );
}

/** Whether the blocks hold more than plain paragraphs: a plain-text edit would drop it. */
function blocksHaveFormatting(json: string): boolean {
  return blocksFromJson(json).some(
    (block) =>
      block.type !== BLOCK_TYPES.PARAGRAPH || /<(?!br\s*\/?>)[a-z]/i.test(block.content || ''),
  );
}

export function TextBlockDataEditor({
  data,
  onChange,
}: {
  data: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const hasRichJson = typeof data.blocksJson === 'string' && data.blocksJson.trim().length > 0;
  const [mode, setMode] = useState<'block' | 'plain'>(hasRichJson ? 'block' : 'plain');
  const bodyText = String(data.body ?? '');
  const editorJson = useMemo(() => {
    if (typeof data.blocksJson === 'string' && data.blocksJson.trim()) {
      return data.blocksJson;
    }
    return blocksJsonFromPlain(bodyText);
  }, [data.blocksJson, bodyText]);
  // A plain-text edit rewrites the blocks from the text alone.
  const [confirmPlain, setConfirmPlain] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink2">Text format</span>
        <div className="inline-flex rounded-lg border border-edge bg-surface p-0.5">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={mode === 'block'}
            onClick={() => setMode('block')}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all ${
              mode === 'block' ? 'bg-accent text-accent-contrast' : 'text-ink3 hover:text-ink'
            }`}
          >
            Block Editor
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-pressed={mode === 'plain'}
            onClick={() => {
              if (mode === 'plain') return;
              if (hasRichJson && blocksHaveFormatting(editorJson)) setConfirmPlain(true);
              else setMode('plain');
            }}
            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-all ${
              mode === 'plain' ? 'bg-accent text-accent-contrast' : 'text-ink3 hover:text-ink'
            }`}
          >
            Plain text
          </button>
        </div>
      </div>

      {mode === 'block' ? (
        <div
          aria-label="Rich block editor"
          className="rounded-lg border border-edge bg-panel p-2 text-ink"
        >
          <BlockNotesEditor
            value={editorJson}
            flushOnBlur
            onChange={(nextJson) => {
              onChange({
                body: plainTextFromBlocks(nextJson),
                blocksJson: nextJson,
              });
            }}
          />
        </div>
      ) : (
        <Field label="Body">
          <textarea
            className={inputCls}
            rows={6}
            value={bodyText}
            onChange={(e) => {
              const nextBody = e.target.value;
              onChange({
                body: nextBody,
                blocksJson: blocksJsonFromPlain(nextBody),
              });
            }}
          />
        </Field>
      )}
      <ConfirmDialog
        open={confirmPlain}
        onClose={() => setConfirmPlain(false)}
        title="Edit this block as plain text?"
        description="Plain text keeps only the words. Your first edit there removes this block’s headings, lists, code, images and formatting."
        confirmLabel="Edit as plain text"
        destructive
        onConfirm={() => setMode('plain')}
      />
    </div>
  );
}

export function RawJsonBlockEditor({
  data,
  onChange,
  onValidityChange,
  onRequestClose,
}: {
  data: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  onValidityChange?: ((valid: boolean) => void) | undefined;
  onRequestClose?: (() => void) | undefined;
}) {
  // Depend on the serialized VALUE, not the `data` object identity. Keyed on
  // identity, any parent re-render that rebuilt the draft (a resolved
  // getAdminPage/listAdminPages promise, say) handed down an equal-but-new
  // object and reset the field mid-edit: the textarea kept the operator's
  // invalid JSON while jsonError cleared, so a broken block rendered as valid.
  const serialized = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const [raw, setRaw] = useState(serialized);
  const [jsonError, setJsonError] = useState('');
  const previousSerialized = useRef(serialized);
  const errorId = useId();
  useEffect(() => {
    if (previousSerialized.current === serialized) return;
    previousSerialized.current = serialized;
    setRaw(serialized);
    setJsonError('');
    onValidityChange?.(true);
  }, [onValidityChange, serialized]);

  return (
    <Field label="JSON data">
      <textarea
        className={`${inputCls} font-mono text-xs`}
        rows={8}
        value={raw}
        aria-invalid={Boolean(jsonError)}
        aria-describedby={jsonError ? errorId : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          event.nativeEvent.stopImmediatePropagation();
          if (event.currentTarget.getAttribute('aria-invalid') !== 'true') onRequestClose?.();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setRaw(next);
          try {
            const parsed = JSON.parse(next) as unknown;
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              setJsonError('JSON data must be an object');
              onValidityChange?.(false);
              return;
            }
            onChange(parsed as Record<string, unknown>);
            setJsonError('');
            onValidityChange?.(true);
          } catch {
            setJsonError('Invalid JSON — fix before leaving this field');
            onValidityChange?.(false);
          }
        }}
      />
      {jsonError ? (
        <p id={errorId} className="mt-1 text-[10px] text-bad" role="alert">
          {jsonError}
        </p>
      ) : null}
    </Field>
  );
}
