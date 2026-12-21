import { RotateCcw } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@admin/lib/cn';
import { type RuntimeLimitDef } from './configWorkbenchModel';

export function BrandConfigPanel({
  contactEmail,
  authorName,
  brandError,
  saving,
  readOnly,
  onContactEmailChange,
  onAuthorNameChange,
  onSubmit,
}: {
  contactEmail: string;
  authorName: string;
  brandError: string;
  saving: boolean;
  readOnly: boolean;
  onContactEmailChange: (value: string) => void;
  onAuthorNameChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      id="config-panel-brand"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-[11px] leading-relaxed text-ink3">
        Public overrides projected on <code className="font-mono">GET /api/config/site</code>. Leave
        blank to inherit the build/env operator defaults.
      </p>
      <Field label="Support & contact email" htmlFor="config-brand-email">
        <input
          id="config-brand-email"
          type="email"
          disabled={readOnly || saving}
          value={contactEmail}
          placeholder="hello@example.com"
          onChange={(event) => onContactEmailChange(event.target.value)}
          className={inputCls}
        />
      </Field>
      <Field label="Author / founder name" htmlFor="config-brand-author">
        <input
          id="config-brand-author"
          type="text"
          maxLength={120}
          disabled={readOnly || saving}
          value={authorName}
          placeholder="Platform author"
          onChange={(event) => onAuthorNameChange(event.target.value)}
          className={inputCls}
        />
      </Field>
      {brandError ? (
        <p role="alert" className="text-xs text-bad">
          {brandError}
        </p>
      ) : null}
    </form>
  );
}

export function RuntimeLimitsPanel({
  limitDefs,
  limits,
  limitsError,
  saving,
  readOnly,
  onLimitChange,
  onResetAll,
  onSubmit,
}: {
  limitDefs: readonly RuntimeLimitDef[];
  limits: Readonly<Record<string, number>>;
  limitsError: string;
  saving: boolean;
  readOnly: boolean;
  onLimitChange: (key: string, value: number) => void;
  onResetAll: () => void;
  onSubmit: () => void;
}) {
  const groups = new Map<string, RuntimeLimitDef[]>();
  for (const def of limitDefs) {
    const list = groups.get(def.group) ?? [];
    list.push(def);
    groups.set(def.group, list);
  }
  const hasOverride = limitDefs.some((def) => (limits[def.key] ?? def.default) !== def.default);

  return (
    <div id="config-panel-limits" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="max-w-xl text-[11px] leading-relaxed text-ink3">
          Admin-only ceilings enforced by the API (never published on public site config). Changes
          propagate across replicas within 5 seconds.
        </p>
        {hasOverride && !readOnly ? (
          <button
            type="button"
            disabled={saving}
            className={cn(btnCls, 'text-[11px]')}
            onClick={onResetAll}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset defaults
          </button>
        ) : null}
      </div>
      {limitDefs.length === 0 ? (
        <p className="text-xs text-ink3">No runtime limits reported by the API.</p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {[...groups.entries()].map(([group, defs]) => (
            <fieldset key={group} className="space-y-2">
              <legend className={consoleChrome.metaLabel}>{group}</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {defs.map((def) => {
                  const value = limits[def.key] ?? def.default;
                  const outOfRange = !Number.isInteger(value) || value < def.min || value > def.max;
                  return (
                    <label
                      key={def.key}
                      className="block space-y-1 rounded-lg border border-edge bg-panel2/50 p-2.5 text-xs text-ink2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{def.label}</span>
                        <span className="text-[10px] text-ink3">
                          {def.min}–{def.max.toLocaleString()} {def.unit}
                        </span>
                      </div>
                      <input
                        type="number"
                        step={1}
                        min={def.min}
                        max={def.max}
                        disabled={readOnly || saving}
                        value={Number.isFinite(value) ? value : ''}
                        onChange={(event) => onLimitChange(def.key, Number(event.target.value))}
                        className={cn(inputCls, outOfRange && 'border-bad')}
                      />
                      <span className="block text-[10px] text-ink3">
                        {def.description} (default {def.default.toLocaleString()})
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {limitsError ? (
            <p role="alert" className="text-xs text-bad">
              {limitsError}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
