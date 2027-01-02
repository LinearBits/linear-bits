import { useMemo, useState } from 'react';
import { CalculatorIcon } from 'lucide-react';
import {
  analyzeConstraintBound,
  CONSTRAINT_PRESETS,
  type ComplexityVerdict,
} from '@/domain/learn/complexityCalculator';
import { cn } from '@/lib/utils/cn';

const VERDICT_TONE: Record<ComplexityVerdict, { label: string; cls: string }> = {
  fast: { label: 'Passes', cls: 'border-good/30 bg-goodbg text-good' },
  tight: { label: 'Tight', cls: 'border-warn/35 bg-warnbg text-warn' },
  tle: { label: 'TLE', cls: 'border-bad/30 bg-badbg text-bad' },
};

/**
 * Interactive Constraint-to-Complexity Calculator: paste any interview bound
 * (`n <= 10^5`, `500`, `20`, `10^9`) and see safe vs. TLE Big-O complexities instantly.
 */
export function ConstraintCalculatorWidget() {
  const [rawInput, setRawInput] = useState('10^5');
  const analysis = useMemo(() => analyzeConstraintBound(rawInput), [rawInput]);

  return (
    <section
      data-testid="constraint-calculator-widget"
      aria-label="Interactive constraint to complexity calculator"
      className="space-y-3 rounded-lg border border-border-default bg-surface-100 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalculatorIcon className="size-4 text-accent" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-ink">
            Live Constraint-to-Complexity Calculator
          </h3>
        </div>
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Constraint presets"
        >
          {CONSTRAINT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              tabIndex={0}
              type="button"
              onClick={() => setRawInput(preset.input)}
              className={cn(
                'rounded border px-2 py-0.5 font-mono text-xs transition-colors',
                rawInput.trim() === preset.input
                  ? 'border-accent bg-accent-bg font-semibold text-accent'
                  : 'border-edge bg-studio text-ink2 hover:text-ink',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-ink2">
          <span>Max input n:</span>
          <input
            type="text"
            aria-label="Maximum input constraint n"
            value={rawInput}
            onChange={(event) => setRawInput(event.target.value)}
            placeholder="e.g. 10^5, 5000, 20"
            className="h-8 w-40 rounded-md border border-edge bg-bg px-2.5 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
          />
        </label>
        {analysis ? (
          <span className="text-xs text-ink2">
            Target: <strong className="font-mono text-accent">{analysis.targetBigO}</strong> ·{' '}
            {analysis.headline}
          </span>
        ) : (
          <span className="text-xs text-warn">
            Enter a positive bound like <code>10^5</code>, <code>5000</code>, or <code>20</code>.
          </span>
        )}
      </div>

      {analysis ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {analysis.rows.map((row) => {
              const badge = VERDICT_TONE[row.verdict];
              return (
                <div
                  key={row.bigO}
                  className="flex flex-col gap-1 rounded-md border border-border-muted bg-studio px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap font-mono font-semibold text-ink">
                      {row.bigO}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-0 text-xs font-semibold',
                        badge.cls,
                      )}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-ink3">
                    {row.approxOps} ops
                  </span>
                </div>
              );
            })}
          </div>
          <p className="m-0 text-xs text-ink3">
            <strong className="text-ink2">Trap to watch:</strong> {analysis.interviewTrap}
          </p>
        </>
      ) : null}
    </section>
  );
}
