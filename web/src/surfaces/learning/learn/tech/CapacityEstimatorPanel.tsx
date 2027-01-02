import { useMemo, useState } from 'react';
import {
  ActivityIcon,
  CheckIcon,
  CopyIcon,
  DatabaseIcon,
  GaugeIcon,
  RotateCcwIcon,
  ZapIcon,
} from 'lucide-react';
import {
  CAPACITY_PRESETS,
  LATENCY_REFERENCE_NUMBERS,
  estimateSystemCapacity,
  formatCapacityMarkdown,
  formatCompactNumber,
  formatStorageGb,
  type CapacityInput,
  type CapacityPreset,
} from '@/domain/learn/capacityEstimator';

function presetToInput(preset: CapacityPreset): CapacityInput {
  return {
    dauMillions: preset.dauMillions,
    actionsPerUserPerDay: preset.actionsPerUserPerDay,
    readToWriteRatio: preset.readToWriteRatio,
    avgPayloadKb: preset.avgPayloadKb,
    peakMultiplier: preset.peakMultiplier,
    retentionYears: preset.retentionYears,
    replicationFactor: preset.replicationFactor,
  };
}

interface NumericFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  step: number;
  unit?: string;
  onChange: (next: number) => void;
}

function NumericField({ id, label, value, min, step, unit, onChange }: NumericFieldProps) {
  return (
    <label htmlFor={id} className="block rounded-lg border border-edge bg-panel px-3 py-2 text-xs">
      <span className="flex items-center justify-between gap-2 font-medium text-ink2">
        <span>{label}</span>
        {unit ? <span className="font-mono text-ink3">{unit}</span> : null}
      </span>
      <input
        id={id}
        type="number"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : min}
        onChange={(event) => {
          const parsed = Number.parseFloat(event.target.value);
          if (Number.isFinite(parsed)) onChange(Math.max(min, parsed));
        }}
        className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2 py-1 font-mono text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
      />
    </label>
  );
}

export function CapacityEstimatorPanel({
  onCopyText,
  copied,
}: {
  onCopyText: (text: string) => void;
  copied: boolean;
}) {
  const defaultPreset = CAPACITY_PRESETS[0]!;
  const [selectedPresetId, setSelectedPresetId] = useState(defaultPreset.id);
  const [systemName, setSystemName] = useState(defaultPreset.name);
  const [input, setInput] = useState<CapacityInput>(() => presetToInput(defaultPreset));

  const activePreset = useMemo(
    () => CAPACITY_PRESETS.find((preset) => preset.id === selectedPresetId) ?? defaultPreset,
    [selectedPresetId, defaultPreset],
  );

  const result = useMemo(() => estimateSystemCapacity(input), [input]);
  const markdown = useMemo(
    () => formatCapacityMarkdown(systemName.trim() || activePreset.name, input, result),
    [systemName, activePreset.name, input, result],
  );

  const applyPreset = (preset: CapacityPreset) => {
    setSelectedPresetId(preset.id);
    setSystemName(preset.name);
    setInput(presetToInput(preset));
  };

  const updateField = <K extends keyof CapacityInput>(key: K, value: CapacityInput[K]) => {
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-5" data-testid="capacity-estimator-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Back-of-the-Envelope Capacity Estimator
          </h2>
          <p className="mt-0.5 text-xs text-ink3">
            Derive QPS, replicated storage, 80/20 hot cache size, and peak egress bandwidth in 60
            seconds during system design rounds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={() => applyPreset(activePreset)}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/60 hover:text-ink active:scale-[0.98]"
          >
            <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden />
            Reset preset
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => onCopyText(markdown)}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/50 bg-accent-bg px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]"
          >
            {copied ? (
              <CheckIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <CopyIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {copied ? 'Copied estimate' : 'Copy Markdown'}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="System presets"
        >
          {CAPACITY_PRESETS.map((preset) => {
            const active = preset.id === selectedPresetId;
            return (
              <button
                tabIndex={0}
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyPreset(preset)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors active:scale-[0.98] ${
                  active
                    ? 'border-accent bg-accent-bg text-accent'
                    : 'border-edge bg-panel text-ink2 hover:border-accent/50 hover:text-ink'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-ink3">{activePreset.summary}</p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <label
          htmlFor="cap-system-name"
          className="block rounded-lg border border-edge bg-panel px-3 py-2 text-xs sm:col-span-2 lg:col-span-1"
        >
          <span className="font-medium text-ink2">System label</span>
          <input
            id="cap-system-name"
            type="text"
            value={systemName}
            onChange={(event) => setSystemName(event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </label>
        <NumericField
          id="cap-dau"
          label="Daily active users"
          unit="M"
          min={0.1}
          step={1}
          value={input.dauMillions}
          onChange={(v) => updateField('dauMillions', v)}
        />
        <NumericField
          id="cap-actions"
          label="Writes / user / day"
          unit="ops"
          min={0.1}
          step={0.5}
          value={input.actionsPerUserPerDay}
          onChange={(v) => updateField('actionsPerUserPerDay', v)}
        />
        <NumericField
          id="cap-ratio"
          label="Read : Write ratio"
          unit="×"
          min={0.1}
          step={1}
          value={input.readToWriteRatio}
          onChange={(v) => updateField('readToWriteRatio', v)}
        />
        <NumericField
          id="cap-payload"
          label="Avg payload size"
          unit="KB"
          min={0.1}
          step={0.5}
          value={input.avgPayloadKb}
          onChange={(v) => updateField('avgPayloadKb', v)}
        />
        <NumericField
          id="cap-peak"
          label="Peak traffic burst"
          unit="× avg"
          min={1}
          step={0.5}
          value={input.peakMultiplier}
          onChange={(v) => updateField('peakMultiplier', v)}
        />
        <NumericField
          id="cap-retention"
          label="Retention window"
          unit="years"
          min={1}
          step={1}
          value={input.retentionYears}
          onChange={(v) => updateField('retentionYears', v)}
        />
        <NumericField
          id="cap-replication"
          label="Replication factor"
          unit="copies"
          min={1}
          step={1}
          value={input.replicationFactor}
          onChange={(v) => updateField('replicationFactor', v)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <section className="rounded-lg border border-edge bg-panel p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink3">
            <ZapIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Write QPS
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-ink">
            {formatCompactNumber(result.peakWriteQps)}
            <span className="ml-1 text-xs font-normal text-ink3">peak</span>
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-ink2">
            {formatCompactNumber(result.writeQps)} avg / sec
          </p>
        </section>

        <section className="rounded-lg border border-edge bg-panel p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink3">
            <ActivityIcon className="h-3.5 w-3.5 text-good" aria-hidden />
            Read QPS
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-ink">
            {formatCompactNumber(result.peakReadQps)}
            <span className="ml-1 text-xs font-normal text-ink3">peak</span>
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-ink2">
            {formatCompactNumber(result.readQps)} avg / sec
          </p>
        </section>

        <section className="rounded-lg border border-edge bg-panel p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink3">
            <DatabaseIcon className="h-3.5 w-3.5 text-warn" aria-hidden />
            Storage ({input.retentionYears}y, {input.replicationFactor}×)
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-ink">
            {result.totalRetentionTb.toFixed(1)} TB
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-ink2">
            {formatStorageGb(result.dailyStorageGb)}/day · {result.yearlyStorageTb.toFixed(2)} TB/yr
          </p>
        </section>

        <section className="rounded-lg border border-edge bg-panel p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink3">
            <GaugeIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Hot Cache & Egress
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-ink">
            {formatStorageGb(result.hotCacheGb)}
            <span className="ml-1 text-xs font-normal text-ink3">RAM</span>
          </p>
          <p className="mt-0.5 font-mono text-xs tabular-nums text-ink2">
            {formatCompactNumber(result.readBandwidthMbps)} Mbps out ·{' '}
            {formatCompactNumber(result.writeBandwidthMbps)} in
          </p>
        </section>
      </div>

      <section className="rounded-lg border border-accent/35 bg-panel2 p-3.5">
        <h3 className="text-xs font-semibold text-ink">Interview Architectural Takeaways</h3>
        <ul className="mt-2 space-y-1.5 text-xs text-ink2">
          {result.architectureNotes.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-edge bg-panel p-3.5">
        <h3 className="text-xs font-semibold text-ink">
          Latency Numbers Every Engineer Should Know
        </h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-edge text-ink3">
                <th className="py-1.5 pr-3 font-medium">Operation</th>
                <th className="py-1.5 pr-3 font-medium">Order of Magnitude</th>
                <th className="py-1.5 font-medium">Interview Cue</th>
              </tr>
            </thead>
            <tbody>
              {LATENCY_REFERENCE_NUMBERS.map((row) => (
                <tr key={row.operation} className="border-b border-edge/50 last:border-b-0">
                  <td className="py-1.5 pr-3 font-medium text-ink">{row.operation}</td>
                  <td className="py-1.5 pr-3 font-mono tabular-nums text-accent">{row.latency}</td>
                  <td className="py-1.5 text-ink2">{row.interviewCue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
