import { ActivityIcon, SlidersIcon } from 'lucide-react';
import { formatDecimal } from './format';
import type { SimulatorSpec } from './simulatorStack';

export function SimulatorParamControls({
  spec,
  values,
  compact,
  onChange,
  onApplyPreset,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
  compact: boolean;
  onChange: (key: string, value: number) => void;
  onApplyPreset: (values: Readonly<Record<string, number>>) => void;
}) {
  return (
    <>
      {spec.presets.length > 0 && !compact ? (
        <div className="as-sim__presets" role="group" aria-label="Simulator presets">
          <span className="as-sim__presets-label">
            <ActivityIcon size={12} aria-hidden="true" /> Scenarios:
          </span>
          {spec.presets.map((preset) => (
            <button
              tabIndex={0}
              key={preset.id}
              type="button"
              className="as-sim__preset-chip"
              title={preset.description}
              onClick={() => onApplyPreset(preset.values)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="as-sim__controls" role="group" aria-label="Simulator parameters">
        {spec.params.map((param) => {
          const val = values[param.key] ?? param.defaultValue;
          return (
            <label key={param.key} className="as-sim__control">
              <span className="as-sim__control-head">
                <span>
                  <SlidersIcon size={11} aria-hidden="true" /> {param.label}
                </span>
                <strong>
                  {formatDecimal(val, Number.isInteger(param.step) ? 0 : 2)}
                  {param.unit ? ` ${param.unit}` : ''}
                </strong>
              </span>
              <input
                type="range"
                min={param.min}
                max={param.max}
                step={param.step}
                value={val}
                onChange={(e) => onChange(param.key, Number(e.target.value))}
              />
            </label>
          );
        })}
      </div>
    </>
  );
}
