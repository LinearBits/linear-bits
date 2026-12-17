import { useState } from 'react';
import type { CourseStudyCalculator, CourseStudyCalculatorInput } from '@linearbits/sdk';
import { Button, Callout, cn, Meter, Select, StatCard, TextInput } from '@linearbits/sdk/ui';
import { evaluateCalculator } from './calculators';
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
  if (input.kind === 'select') {
    return (
      <Select
        label={input.label}
        value={String(value)}
        options={input.options ?? []}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const unit = input.unit ? ` ${input.unit}` : '';
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-ink2">
      <span>
        {input.label}
        {input.kind === 'range' ? (
          <span className="ms-1 font-semibold tabular-nums text-ink">
            {typeof value === 'number' ? formatNumber(value) : value}
            {unit}
          </span>
        ) : input.unit ? (
          <span className="ms-1 text-ink3">({input.unit})</span>
        ) : null}
      </span>
      {input.kind === 'range' ? (
        <input
          type="range"
          className="w-full accent-[var(--accent)]"
          min={input.min}
          max={input.max}
          step={input.step}
          value={value}
          aria-valuetext={`${typeof value === 'number' ? formatNumber(value) : value}${unit}`}
          onChange={(event) => onChange(clampInputValue(input, Number(event.target.value)))}
        />
      ) : (
        <TextInput
          type="number"
          min={input.min}
          max={input.max}
          step={input.step}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => onChange(clampInputValue(input, value))}
        />
      )}
    </label>
  );
}

export function CalculatorTool({ spec }: { readonly spec: CourseStudyCalculator }) {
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

  return (
    <div className={cn('flex flex-col', ITEM_GAP)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink3">{spec.summary}</p>
        <Button
          size="xs"
          variant="quiet"
          onClick={() =>
            setValues(Object.fromEntries(spec.inputs.map((input) => [input.id, input.defaultValue])))
          }
        >
          Reset defaults
        </Button>
      </div>
      <CardGrid min="12rem" fit>
        {spec.inputs.map((input) => (
          <CalculatorField
            key={input.id}
            input={input}
            value={values[input.id] ?? input.defaultValue}
            onChange={(value) => setValues({ ...values, [input.id]: value })}
          />
        ))}
      </CardGrid>
      {metrics.length ? (
        <CardGrid min="10rem" fit>
          {metrics.map((metric) => (
            <StatCard
              key={metric.label}
              className="tabular-nums"
              label={metric.label}
              value={metric.value}
              hint={metric.sub}
            />
          ))}
        </CardGrid>
      ) : (
        <Callout tone="warn">
          This version of the Workbench has no formula for “{spec.preset}”.
        </Callout>
      )}
      {bars.length ? (
        <div className="flex flex-col gap-2">
          {bars.map((bar) => (
            <div key={bar.label} className="flex flex-col gap-1">
              <span className="text-xs text-ink2">{bar.label}</span>
              <Meter value={bar.ratio} tone={bar.ok ? 'good' : 'bad'} label={bar.label} />
            </div>
          ))}
        </div>
      ) : null}
      {spec.notes?.length ? (
        <ul className="list-disc ps-4 text-xs leading-relaxed text-ink2">
          {spec.notes.map((note, index) => (
            <li key={index}>
              <StudyText text={note} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
