import { useId, type ReactNode } from 'react';
import { RotateCcwIcon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import { INPUT_CLS } from '@linearbits/design/ui/formControls';
import { focusRing, RADIUS_CTRL } from '@linearbits/design/ui/typography';
import type { TemplateFormatOptions } from '../format';
import { variablePlaceholder, variableQuickPicks } from '../hints';
import { variableChoices } from '../movingLabel';
import type { TemplateOption, TemplateVariable, TemplateVariableType } from '../types';
import type { ResolvedTemplateValue } from '../values';

const INPUT_TYPE: Partial<Readonly<Record<TemplateVariableType, string>>> = {
  date: 'date',
  time: 'time',
  email: 'email',
  phone: 'tel',
  url: 'url',
};

const INPUT_MODE: Partial<Readonly<Record<TemplateVariableType, 'decimal' | 'numeric'>>> = {
  number: 'decimal',
  money: 'decimal',
  percent: 'decimal',
};

const MAX_PICKS = 6;
/** Up to this many short answers read better as buttons than as a menu. */
const MAX_CHOICE_BUTTONS = 4;

const PICK_CLS =
  'inline-flex min-h-6 max-w-full items-center rounded-full border px-2 text-[12px] leading-tight transition-colors motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:px-3';

function PickButton({
  label,
  selected,
  disabled,
  onPick,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onPick: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onPick}
      className={cn(
        focusRing,
        PICK_CLS,
        selected
          ? 'border-accent bg-accent/12 font-medium text-ink'
          : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
      )}
    >
      <span className="truncate">{label}</span>
    </button>
  );
}

function VariableControl({
  id,
  variable,
  choices,
  value,
  disabled,
  describedBy,
  invalid,
  onChange,
}: {
  readonly id: string;
  readonly variable: TemplateVariable;
  readonly choices: readonly TemplateOption[];
  readonly value: string;
  readonly disabled: boolean;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly onChange: (value: string) => void;
}) {
  const shared = {
    id,
    disabled,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
    'aria-required': variable.optional ? undefined : true,
  };
  if (variable.type === 'toggle') {
    return (
      <input
        {...shared}
        type="checkbox"
        checked={value === 'true'}
        onChange={(event) => onChange(event.target.checked ? 'true' : 'false')}
        className="size-4 accent-[var(--accent)]"
      />
    );
  }
  if (variable.type === 'choice' && choices.length > 0) {
    return (
      <select
        {...shared}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(INPUT_CLS, 'pointer-coarse:min-h-11')}
      >
        <option value="">{variable.optional ? 'None' : 'Choose…'}</option>
        {choices.map((option) => (
          <option key={`${option.value}:${option.label}`} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (variable.type === 'longText') {
    return (
      <textarea
        {...shared}
        rows={3}
        value={value}
        placeholder={variablePlaceholder(variable)}
        onChange={(event) => onChange(event.target.value)}
        className={cn(INPUT_CLS, 'min-h-16 resize-y leading-relaxed')}
      />
    );
  }
  return (
    <input
      {...shared}
      type={INPUT_TYPE[variable.type ?? 'text'] ?? 'text'}
      inputMode={INPUT_MODE[variable.type ?? 'text']}
      value={value}
      placeholder={variablePlaceholder(variable)}
      autoComplete="off"
      onChange={(event) => onChange(event.target.value)}
      className={cn(INPUT_CLS, 'pointer-coarse:min-h-11')}
    />
  );
}

export interface TemplateFieldsProps extends TemplateFormatOptions {
  readonly variables: readonly TemplateVariable[];
  readonly resolved: Readonly<Record<string, ResolvedTemplateValue>>;
  readonly onChange: (key: string, value: string) => void;
  readonly onReset?: ((key: string) => void) | undefined;
  /** Where the app's own values come from, such as "From this job". */
  readonly contextLabel?: string | undefined;
  /** Show what is wrong with each field, usually after a first try to finish. */
  readonly problems?: Readonly<Record<string, string>> | undefined;
  readonly disabled?: boolean | undefined;
  /** Give the fields stable ids, so a preview can move focus to one. */
  readonly idPrefix?: string | undefined;
  readonly className?: string | undefined;
}

export function templateFieldId(prefix: string, key: string): string {
  return `${prefix}-${key}`;
}

/** The form for a template's variables: typed inputs, ready answers and where each value came from. */
export function TemplateFields({
  variables,
  resolved,
  onChange,
  onReset,
  contextLabel = 'Filled in for you',
  problems,
  disabled = false,
  idPrefix,
  className,
  ...format
}: TemplateFieldsProps) {
  const ownPrefix = useId();
  const prefix = idPrefix ?? ownPrefix;
  const groups = new Map<string, TemplateVariable[]>();
  for (const variable of variables) {
    const name = variable.group ?? '';
    groups.set(name, [...(groups.get(name) ?? []), variable]);
  }

  const field = (variable: TemplateVariable): ReactNode => {
    const id = templateFieldId(prefix, variable.key);
    const current = resolved[variable.key] ?? { value: '', origin: 'missing' as const };
    const problem = problems?.[variable.key];
    const origin =
      current.origin === 'context'
        ? contextLabel
        : current.origin === 'remembered'
          ? 'From last time'
          : null;
    const note = problem ?? variable.help ?? origin;
    const noteId = `${id}-note`;
    const options = variable.type === 'choice' ? variableChoices(variable, format) : [];
    const asButtons =
      variable.type === 'choice' && options.length > 0 && options.length <= MAX_CHOICE_BUTTONS;
    const picks =
      variable.type === 'choice' || variable.type === 'toggle'
        ? []
        : variableQuickPicks(variable, format).slice(0, MAX_PICKS);
    const labelNode = (
      <>
        {variable.label}
        {variable.optional && variable.type !== 'toggle' ? (
          <span className="font-normal text-ink3"> (optional)</span>
        ) : null}
      </>
    );
    return (
      <div
        key={variable.key}
        className={cn(
          'flex min-w-0 flex-col gap-1',
          variable.type === 'longText' && 'sm:col-span-full',
        )}
      >
        <div
          className={cn(
            'flex min-w-0 items-center gap-2',
            variable.type === 'toggle' && 'flex-row-reverse justify-end',
          )}
        >
          {asButtons ? (
            <span id={`${id}-label`} className="min-w-0 flex-1 text-[13px] font-medium text-ink">
              {labelNode}
            </span>
          ) : (
            <label htmlFor={id} className="min-w-0 flex-1 text-[13px] font-medium text-ink">
              {labelNode}
            </label>
          )}
          {variable.type === 'toggle' ? (
            <VariableControl
              id={id}
              variable={variable}
              choices={options}
              value={current.value}
              disabled={disabled}
              describedBy={note ? noteId : undefined}
              invalid={Boolean(problem)}
              onChange={(value) => onChange(variable.key, value)}
            />
          ) : onReset && (current.origin === 'typed' || current.cleared) ? (
            <button
              tabIndex={0}
              type="button"
              disabled={disabled}
              onClick={() => onReset(variable.key)}
              aria-label={`Reset ${variable.label}`}
              title="Reset"
              className={cn(
                focusRing,
                RADIUS_CTRL,
                'grid size-6 shrink-0 place-items-center text-ink3 hover:bg-panel2 hover:text-ink pointer-coarse:size-11',
              )}
            >
              <RotateCcwIcon aria-hidden="true" className="size-3.5" />
            </button>
          ) : null}
        </div>
        {asButtons ? (
          <div
            id={id}
            role="group"
            aria-labelledby={`${id}-label`}
            aria-describedby={note ? noteId : undefined}
            tabIndex={-1}
            className="flex flex-wrap gap-1.5"
          >
            {options.map((option) => (
              <PickButton
                key={`${option.value}:${option.label}`}
                label={option.label}
                selected={current.value === option.value}
                disabled={disabled}
                onPick={() => onChange(variable.key, option.value)}
              />
            ))}
          </div>
        ) : variable.type === 'toggle' ? null : (
          <VariableControl
            id={id}
            variable={variable}
            choices={options}
            value={current.value}
            disabled={disabled}
            describedBy={note ? noteId : undefined}
            invalid={Boolean(problem)}
            onChange={(value) => onChange(variable.key, value)}
          />
        )}
        {picks.length > 0 ? (
          <div
            role="group"
            aria-label={`Ready answers for ${variable.label}`}
            className="flex flex-wrap gap-1"
          >
            {picks.map((pick) => (
              <PickButton
                key={`${pick.value}:${pick.label ?? ''}`}
                label={pick.label ?? pick.value}
                selected={current.value === pick.value}
                disabled={disabled}
                onPick={() => onChange(variable.key, pick.value)}
              />
            ))}
          </div>
        ) : null}
        {note ? (
          <p
            id={noteId}
            className={cn('m-0 text-[12px] leading-snug', problem ? 'text-bad' : 'text-ink3')}
          >
            {note}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div className={cn('flex min-w-0 flex-col gap-4', className)}>
      {[...groups].map(([name, items]) =>
        name ? (
          <fieldset key={name} className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 p-0 text-[12px] font-semibold text-ink2">{name}</legend>
            <div className="grid min-w-0 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
              {items.map(field)}
            </div>
          </fieldset>
        ) : (
          <div
            key="ungrouped"
            className="grid min-w-0 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]"
          >
            {items.map(field)}
          </div>
        ),
      )}
    </div>
  );
}
