import { getEffect } from '../registry';
import { Field } from '@linearbits/shared/ui/formControls';
import { nodeText } from '@linearbits/design/ui/typography';
import type { EffectControlsProps } from './effectControlsTypes';
import { clamp, finiteNumber } from '@/lib/utils/clamp';

function fieldLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  return clamp(finiteNumber(value, fallback), min, max);
}

interface GenericEffectControlsProps extends EffectControlsProps {
  readonly effectId: string;
}

export function GenericEffectControls({
  effectId,
  data,
  onChange,
}: GenericEffectControlsProps): React.ReactNode {
  const effect = getEffect(effectId);
  if (!effect) return null;

  const defaults = (effect.defaultData ?? {}) as Record<string, unknown>;
  const keys = Object.keys(defaults);
  if (keys.length === 0) return null;

  return (
    <div className="effect-controls effect-controls--generic flex flex-col gap-2">
      {keys.map((key) => {
        const sample = defaults[key];
        const value = (data[key] ?? sample) as unknown;

        if (typeof sample === 'boolean') {
          const checked = typeof value === 'boolean' ? value : sample;
          return (
            <label
              key={key}
              className="effect-toggle-row nodrag flex cursor-pointer items-center gap-2 text-ink2"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange({ [key]: e.target.checked })}
              />
              <span className={nodeText.sm}>{fieldLabel(key)}</span>
            </label>
          );
        }

        if (typeof sample === 'number') {
          const min = key === 'skip' ? 0 : key === 'times' ? 2 : 0;
          const max = key === 'skip' ? 20 : key === 'times' ? 4 : 100;
          const n = clampNumber(value, sample, min, max);
          const useRange = key === 'times';
          return (
            <Field key={key} label={fieldLabel(key)}>
              {useRange ? (
                <>
                  <span className={`effect-value-pill ${nodeText.sm}`}>×{n}</span>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={n}
                    onChange={(e) => onChange({ [key]: Number(e.target.value) })}
                    className="effect-range nodrag w-full"
                  />
                </>
              ) : (
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={n}
                  onChange={(e) => {
                    // An empty or half-typed field parses as NaN (and `Number('')`
                    // as 0), which used to snap the control to zero mid-edit. Hold
                    // the current value until the text is a number, and keep it in
                    // the declared range the way the range input already does.
                    const parsed = Number(e.target.value);
                    if (e.target.value === '' || Number.isNaN(parsed)) return;
                    onChange({ [key]: clampNumber(parsed, sample, min, max) });
                  }}
                  className="effect-number nodrag w-full rounded border border-edge bg-panel2 px-2 py-1"
                />
              )}
            </Field>
          );
        }

        return null;
      })}
    </div>
  );
}
