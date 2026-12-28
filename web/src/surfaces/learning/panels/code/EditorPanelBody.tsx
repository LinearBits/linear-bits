import { memo, useEffect, useMemo, useState } from 'react';
import { PlayIcon } from 'lucide-react';
import { Btn, Field, Hint, TextArea, TextInput } from '@linearbits/shared/ui/formControls';
import { Chip } from '@linearbits/design/components';
import { nodeIconGlyph, nodeText } from '@linearbits/design/ui/typography';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';
import { Section } from '@/components/shared/nodeui/sections';
import type { InputBuilderKind } from '@linear-anim/runtime/core/effectTypes';
import { CategorySelectItems } from '../../../../components/shared/CategorySelectItems';
import { INPUT_BUILDERS } from '../../../../effects/inputBuilders';

/**
 * The panel's only reader of the per-tick frame context, so a playback step
 * re-renders the visual builder's playhead instead of the whole input form.
 */
function BuilderWithPlayhead({
  kind,
  onApply,
}: {
  kind: InputBuilderKind;
  onApply: (v: unknown) => void;
}) {
  const { player } = useCanvasFrame();
  const Builder = INPUT_BUILDERS[kind];
  return <Builder onApply={onApply} playheadCol={player.index % 8} />;
}

/** Input editor with optional visual builders (pad, beat, arpeggiator, etc.). */
export const EditorPanelBody = memo(function EditorPanelBody() {
  const { plugin, inputId, setInputId, customInput, setCustomInput } = useCanvasStatic();
  const fields = plugin.editable;
  const builders = plugin.inputBuilders ?? (['custom'] as InputBuilderKind[]);
  const [pickedBuilder, setBuilderKind] = useState<InputBuilderKind>(builders[0] ?? 'custom');
  // The panel outlives a plugin switch; a builder the new plugin lacks falls back
  // to its first rather than showing the previous plugin's builder.
  const builderKind = builders.includes(pickedBuilder) ? pickedBuilder : (builders[0] ?? 'custom');

  const sampleCategories = useMemo(
    () => [
      {
        label: 'Samples',
        items: plugin.inputs.map((i) => ({ id: i.id, label: i.label })),
      },
    ],
    [plugin.inputs],
  );

  const activeInputId =
    (inputId && plugin.inputs.some((i) => i.id === inputId) ? inputId : plugin.inputs[0]?.id) ?? '';
  const sample =
    plugin.inputs.find((i) => i.id === activeInputId)?.value ?? plugin.inputs[0]?.value;
  const value = (customInput ?? sample) as Record<string, unknown>;
  const seed = useMemo(() => {
    const d: Record<string, string> = {};
    for (const f of fields ?? []) {
      const v = value?.[f.key];
      d[f.key] =
        f.type === 'numberArray' ? (Array.isArray(v) ? v.join(', ') : '') : String(v ?? '');
    }
    return d;
  }, [fields, value]);
  const [draft, setDraft] = useState(seed);
  useEffect(() => setDraft(seed), [seed]);
  const [json, setJson] = useState('');
  const [jsonErr, setJsonErr] = useState('');
  const hasFields = !!fields?.length;

  const importJson = () => {
    try {
      const parsed: unknown = JSON.parse(json);
      if (hasFields && (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))) {
        setJsonErr('Expected a JSON object');
        return;
      }
      if (!hasFields && (parsed === null || typeof parsed !== 'object')) {
        setJsonErr('Expected a JSON object or array');
        return;
      }
      setCustomInput(parsed);
      setJsonErr('');
    } catch {
      setJsonErr('Invalid JSON');
    }
  };

  const parse = (f: NonNullable<typeof fields>[number], raw: string): unknown => {
    if (f.type === 'numberArray') {
      let arr = raw
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isFinite(n));
      if (f.min != null) arr = arr.map((n) => Math.max(f.min!, n));
      if (f.max != null) arr = arr.map((n) => Math.min(f.max!, n));
      return arr;
    }
    if (f.type === 'number') {
      let n = Number(raw);
      if (!Number.isFinite(n)) n = 0;
      if (f.min != null) n = Math.max(f.min, n);
      if (f.max != null) n = Math.min(f.max, n);
      return n;
    }
    return raw;
  };

  const run = () => {
    const next: Record<string, unknown> = { ...value };
    for (const f of fields ?? []) next[f.key] = parse(f, draft[f.key] ?? '');
    setCustomInput(next);
  };

  const hasBuilder = builderKind !== 'custom' && !!INPUT_BUILDERS[builderKind];

  const applyBuilder = (v: unknown) => {
    if (Array.isArray(v) && fields?.some((f) => f.type === 'numberArray')) {
      const key = fields.find((f) => f.type === 'numberArray')!.key;
      setCustomInput({ ...value, [key]: v });
    } else {
      setCustomInput(v);
    }
  };

  return (
    <div className="code-panel code-panel--editor nodrag flex flex-col gap-2.5">
      {builders.length > 1 && (
        <div className="input-builder-tabs flex flex-wrap gap-1">
          {builders.map((b) => (
            <button
              tabIndex={0}
              key={b}
              type="button"
              onClick={() => setBuilderKind(b)}
              className={cn(
                'input-builder-tab rounded border px-1.5 py-0.5 capitalize',
                builderKind === b
                  ? 'input-builder-tab--active border-accent bg-accentbg text-accent'
                  : 'input-builder-tab--idle border-edge text-ink2',
                nodeText.xs,
              )}
              aria-pressed={builderKind === b}
            >
              {b}
            </button>
          ))}
        </div>
      )}
      {hasBuilder && (
        <Section title="Visual builder" collapsible defaultOpen>
          <BuilderWithPlayhead kind={builderKind} onApply={applyBuilder} />
        </Section>
      )}
      <Field label="Sample input">
        <CategorySelectItems
          categories={sampleCategories}
          value={activeInputId}
          allowEmpty={plugin.inputs.length === 0}
          onChange={(id) => {
            setInputId(id);
            setCustomInput(null);
          }}
        />
      </Field>
      <div className="input-editor-status-row flex items-center justify-between gap-2">
        <Hint>
          {hasFields
            ? 'Edit the input, then Run to replay your own case.'
            : 'Paste a full input as JSON to run a custom dataset.'}
        </Hint>
        <Chip tone={customInput != null ? 'accent' : 'muted'} mono>
          {customInput != null ? 'custom' : 'sample'}
        </Chip>
      </div>
      {hasFields &&
        fields!.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            {...(f.type === 'numberArray' ? { hint: 'comma / space separated' } : {})}
          >
            <TextInput
              value={draft[f.key] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) run();
              }}
              className="font-mono"
            />
          </Field>
        ))}
      {hasFields && (
        <div className="input-editor-actions flex items-center gap-2">
          <Btn variant="good" size="sm" onClick={run} icon={<PlayIcon className={nodeIconGlyph} />}>
            Run
          </Btn>
          {customInput != null && (
            <Btn variant="quiet" size="sm" onClick={() => setCustomInput(null)}>
              Reset to sample
            </Btn>
          )}
        </div>
      )}

      <Section title="Import dataset (JSON)" collapsible defaultOpen={!hasFields}>
        <div className="json-import-panel flex flex-col gap-1.5">
          <TextArea
            value={json}
            onChange={(e) => setJson(e.target.value)}
            placeholder={'{ "values": [3,1,2] }'}
            rows={8}
            className={cn('ws-scroll max-h-[320px] overflow-auto font-mono', nodeText.base)}
          />
          {jsonErr && (
            <Hint>
              <span className="text-bad">{jsonErr}</span>
            </Hint>
          )}
          <div className="json-import-actions flex gap-2">
            <Btn variant="primary" size="xs" onClick={importJson} disabled={!json.trim()}>
              Load JSON
            </Btn>
            <Btn variant="quiet" size="xs" onClick={() => setJson(formatJsonDisplay(value))}>
              Fill current
            </Btn>
          </div>
        </div>
      </Section>
    </div>
  );
});
