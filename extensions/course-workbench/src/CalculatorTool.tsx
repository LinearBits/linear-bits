import { useId, useState } from 'react';
import { LightbulbIcon, RotateCcwIcon } from 'lucide-react';
import type { CourseStudyCalculator, CourseStudyCalculatorInput } from '@linearbits/sdk';
import { Button, Callout, cn, SparkBar, StatCard, TextInput } from '@linearbits/sdk/ui';
import { CalculatorChart } from './calculatorCharts';
import { evaluateCalculator } from './calculators';
import { FieldSelect } from './controls';
import { formatNumber } from './format';
import { CardGrid, ITEM_GAP } from './layout';
import { StudyText } from './studyUi';

function clampInputValue(
  input: CourseStudyCalculatorInput,
  raw: number | string,
): number | string {
  if (input.kind === 'select') return raw;
  if (typeof raw === 'string' && raw.trim() === '') return input.defaultValue;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(parsed)) return input.defaultValue;
  let bounded = parsed;
  if (typeof input.min === 'number' && Number.isFinite(input.min)) {
    bounded = Math.max(input.min, bounded);
  }
  if (typeof input.max === 'number' && Number.isFinite(input.max)) {
    bounded = Math.min(input.max, bounded);
  }
  return bounded;
}

function CalculatorField({
  input,
  value,
  onChange,
}: {
  readonly input: CourseStudyCalculatorInput;
  readonly value: number | string;
  readonly onChange: (value: number | string) => void;
}) {
  const fieldId = useId();
  if (input.kind === 'select') {
    return (
      <FieldSelect
        id={fieldId}
        name={input.id}
        label={input.label}
        value={String(value)}
        options={input.options ?? []}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const unit = input.unit ? ` ${input.unit}` : '';
  const displayVal = typeof value === 'number' ? formatNumber(value) : value;
  return (
    <label htmlFor={fieldId} className="flex flex-col gap-2 text-xs font-medium text-ink2">
      <span className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 leading-snug">{input.label}</span>
        {input.kind === 'range' ? (
          <span className="shrink-0 rounded-md border border-edge/70 bg-panel px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-ink">
            {displayVal}
            {unit}
          </span>
        ) : input.unit ? (
          <span className="shrink-0 text-[11px] text-ink3">({input.unit})</span>
        ) : null}
      </span>
      {input.kind === 'range' ? (
        <div className="flex flex-col gap-1">
          <input
            id={fieldId}
            name={input.id}
            type="range"
            className="h-2 w-full cursor-pointer accent-[var(--accent)]"
            min={input.min}
            max={input.max}
            step={input.step}
            value={value}
            aria-valuetext={`${displayVal}${unit}`}
            onChange={(event) => onChange(clampInputValue(input, Number(event.target.value)))}
          />
          {input.min !== undefined && input.max !== undefined ? (
            <div
              aria-hidden="true"
              className="flex justify-between font-mono text-[10px] tabular-nums text-ink3"
            >
              <span>{formatNumber(input.min)}</span>
              <span>{formatNumber(input.max)}</span>
            </div>
          ) : null}
        </div>
      ) : (
        <TextInput
          id={fieldId}
          name={input.id}
          type="number"
          min={input.min}
          max={input.max}
          step={input.step}
          value={value}
          className="h-9 bg-panel font-mono text-[13px] tabular-nums"
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => onChange(clampInputValue(input, value))}
        />
      )}
    </label>
  );
}

export function CalculatorTool({
  spec,
  hideSummary = false,
}: {
  readonly spec: CourseStudyCalculator;
  readonly hideSummary?: boolean | undefined;
}) {
  const [values, setValues] = useState<Readonly<Record<string, number | string>>>(() =>
    Object.fromEntries(spec.inputs.map((input) => [input.id, input.defaultValue])),
  );
  const clampedValues = Object.fromEntries(
    spec.inputs.map((input) => [
      input.id,
      clampInputValue(input, values[input.id] ?? input.defaultValue),
    ]),
  );
  const { metrics, bars } = evaluateCalculator(spec.preset, clampedValues);
  const hasChanges = spec.inputs.some((input) => values[input.id] !== input.defaultValue);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {!hideSummary ? <p className="max-w-[70ch] text-xs leading-relaxed text-ink3">{spec.summary}</p> : null}

      <div className="grid min-w-0 gap-5 @3xl:grid-cols-[minmax(16rem,19.5rem)_minmax(0,1fr)]">
        {/* Control well */}
        <aside className="flex h-fit flex-col gap-4 rounded-xl border border-edge/80 bg-panel2/30 p-4">
          <div className="flex items-center justify-between gap-2 border-b border-edge/60 pb-2.5">
            <span className="text-xs font-semibold text-ink">Parameters</span>
            <Button
              size="xs"
              variant="quiet"
              disabled={!hasChanges}
              onClick={() =>
                setValues(
                  Object.fromEntries(spec.inputs.map((input) => [input.id, input.defaultValue])),
                )
              }
            >
              <RotateCcwIcon className="size-3" aria-hidden="true" />
              Reset defaults
            </Button>
          </div>
          <div className="flex flex-col gap-4">
            {spec.inputs.map((input) => (
              <CalculatorField
                key={input.id}
                input={input}
                value={values[input.id] ?? input.defaultValue}
                onChange={(value) => setValues({ ...values, [input.id]: value })}
              />
            ))}
          </div>
        </aside>

        {/* Live telemetry output */}
        <div className={cn('flex min-w-0 flex-col gap-4', ITEM_GAP)}>
          {metrics.length ? (
            <CardGrid min="11rem" fit>
              {metrics.map((metric) => (
                <StatCard
                  key={metric.label}
                  className={cn(
                    'tabular-nums',
                    metric.tone === 'good' && 'border-good/35 bg-[var(--tint-emerald-bg,var(--surface))]',
                    metric.tone === 'warn' && 'border-warn/35 bg-[var(--tint-amber-bg,var(--surface))]',
                    metric.tone === 'bad' && 'border-bad/35 bg-[var(--tint-coral-bg,var(--surface))]',
                    metric.tone === 'accent' && 'border-[var(--accent)]/35',
                  )}
                  label={metric.label}
                  value={metric.value}
                  hint={metric.sub}
                  tone={metric.tone ?? 'neutral'}
                />
              ))}
            </CardGrid>
          ) : (
            <Callout tone="warn">
              This version of the Workbench has no formula for “{spec.preset}”.
            </Callout>
          )}

          <CalculatorChart preset={spec.preset} values={clampedValues} />

          {bars.length && spec.preset !== 'complexity-budget' && spec.preset !== 'java-memory-layout' ? (
            <div className="flex flex-col gap-3 rounded-xl border border-edge/80 bg-panel2/20 p-4">
              <p className="text-xs font-semibold text-ink">Comparison breakdown</p>
              <div className="flex flex-col gap-3">
                {bars.map((bar) => (
                  <SparkBar
                    key={bar.label}
                    value={bar.ratio}
                    max={1}
                    label={bar.label}
                    valueLabel={bar.valueLabel ?? `${Math.round(bar.ratio * 100)}%`}
                    tone={bar.tone ?? (bar.ok ? 'good' : 'bad')}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {spec.notes?.length ? (
            <div className="flex flex-col gap-2 rounded-xl border border-edge/70 bg-panel2/20 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <LightbulbIcon className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                Engineering notes
              </p>
              <ul className="max-w-[72ch] list-disc space-y-1.5 ps-4 text-xs leading-relaxed text-ink2">
                {spec.notes.map((note, index) => (
                  <li key={index}>
                    <StudyText text={note} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
