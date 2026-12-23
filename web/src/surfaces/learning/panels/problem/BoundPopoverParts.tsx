import {
  BinaryIcon,
  CheckIcon,
  GaugeIcon,
  OctagonAlertIcon,
  RulerIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import type {
  BoundCapacityCheckpoint,
  BoundCapacityStatus,
  BoundCategory,
  BoundLimitsAnalysis,
} from '@/lib/problem/boundLimitsFormat';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { cn } from '@/lib/utils/cn';

const MAX_METER_BITS = 68;

function bitPct(bits: number): number {
  return Math.max(3, Math.min(100, Math.round((bits / MAX_METER_BITS) * 1000) / 10));
}

export const CATEGORY_ICONS: Readonly<Record<BoundCategory, LucideIcon>> = {
  size: RulerIcon,
  value: GaugeIcon,
  bitwidth: ShieldCheckIcon,
  charset: BinaryIcon,
};

export const CATEGORY_LABELS: Readonly<Record<BoundCategory, string>> = {
  size: 'Size bound',
  value: 'Value bound',
  bitwidth: 'Bit-width',
  charset: 'Charset',
};

/** Remove trailing parenthetical duplications like `(100K)`, `(2³¹−1)`, `(10B)`. */
export function stripParens(text: string): string {
  return text.replace(/\s*\([^)]*\)/g, '').trim();
}

/** Concise checkpoint peak value: `10⁵ (100K)` → `10⁵`, `9.22E18 (2⁶³−1)` → `9.22e18`. */
function compactPeak(raw: string): string {
  return stripParens(raw).replace(/E(\d)/g, 'e$1');
}

/** Concise checkpoint row label + minimal formula without broken nested parens. */
function formatCheckpointMeta(
  cp: BoundCapacityCheckpoint,
  category: BoundCategory,
): { label: string; formula: string } {
  if (category === 'size') {
    if (cp.id === 'single') return { label: 'Index', formula: '' };
    if (cp.id === 'sum') {
      if (/midpoint/i.test(cp.label)) return { label: 'Midpoint', formula: 'lo + hi' };
      return { label: 'Sum', formula: 'n · val' };
    }
    if (/grid/i.test(cp.label)) return { label: 'Grid', formula: 'R × C' };
    return { label: 'Pairs', formula: 'n²' };
  }
  if (category === 'value') {
    if (cp.id === 'single') return { label: 'Single', formula: '' };
    if (cp.id === 'sum') {
      return {
        label: /pair/i.test(cp.label) ? 'Pair sum' : 'Sum',
        formula: /pair/i.test(cp.label) ? 'x + y' : 'n · val',
      };
    }
    return { label: 'Product', formula: 'x · y' };
  }
  if (category === 'bitwidth') {
    if (cp.id === 'single') return { label: stripParens(cp.label), formula: '' };
    if (cp.id === 'sum') {
      return {
        label: /unclamped/i.test(cp.label) ? 'a + b' : 'Add',
        formula: /add/i.test(cp.label) ? '2M − 2' : '',
      };
    }
    return {
      label: /unclamped/i.test(cp.label) ? 'a × b' : 'Multiply',
      formula: /mul/i.test(cp.label) ? '(M − 1)²' : '',
    };
  }
  // charset
  return { label: stripParens(cp.label), formula: '' };
}

function shortStatusLabel(status: BoundCapacityStatus, fullLabel: string): string {
  if (status === 'safe-32') return '32b OK';
  if (status === 'tight-32') {
    return /−x/.test(fullLabel) ? '−x edge' : '32b tight';
  }
  if (status === 'needs-64') return '→ 64b';
  return '→ BigInt';
}

function statusIconFor(status: BoundCapacityStatus): LucideIcon {
  if (status === 'safe-32') return CheckIcon;
  if (status === 'needs-bigint') return OctagonAlertIcon;
  return TriangleAlertIcon;
}

/** Crisp inline SVG emblem for Java, Go, or Python. */
export function LanguageSvgIcon({
  lang,
  className,
}: {
  lang: ProgrammingLanguage;
  className?: string;
}) {
  if (lang === 'java') {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={cn('problem-bound-lang-svg', className)}
        data-lang-icon="java"
        aria-hidden
      >
        <path
          d="M6.2 2.1c.9 1.1-.8 1.9 0 3M9.1 1.7c.9 1.1-.7 2 0 3.2"
          stroke="#f97316"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M3.5 6.5h7v3.2a3.3 3.3 0 0 1-3.3 3.3H6.8a3.3 3.3 0 0 1-3.3-3.3V6.5Z"
          stroke="currentColor"
          strokeWidth="1.3"
          fill="color-mix(in srgb, #f97316 20%, transparent)"
        />
        <path
          d="M10.5 7.2h1.2a1.4 1.4 0 0 1 0 2.8h-1.2"
          stroke="#f97316"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path d="M2.6 14.2h8.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  if (lang === 'go') {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        className={cn('problem-bound-lang-svg', className)}
        data-lang-icon="go"
        aria-hidden
      >
        <path
          d="M1.2 5.5h2.6M.8 8h2.2M1.6 10.5h2"
          stroke="#06b6d4"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <rect
          x="4.4"
          y="3.2"
          width="10.4"
          height="9.6"
          rx="4.8"
          stroke="#06b6d4"
          strokeWidth="1.35"
          fill="color-mix(in srgb, #06b6d4 20%, transparent)"
        />
        <circle cx="8" cy="7.5" r="1" fill="currentColor" />
        <circle cx="11.4" cy="7.5" r="1" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn('problem-bound-lang-svg', className)}
      data-lang-icon="python"
      aria-hidden
    >
      <path
        d="M8 2c-2.6 0-2.4 1.1-2.4 1.1v1.4h2.5v.5H4.4S2 4.8 2 7.6c0 2.8 2.1 2.7 2.1 2.7h1.2V9c0-.9.8-1.6 1.6-1.6h2.8c.8 0 1.4-.6 1.4-1.4V3.4S11.3 2 8 2Z"
        stroke="#3b82f6"
        strokeWidth="1.25"
        fill="color-mix(in srgb, #3b82f6 22%, transparent)"
      />
      <path
        d="M8 14c2.6 0 2.4-1.1 2.4-1.1v-1.4H7.9V11h3.7S14 11.2 14 8.4c0-2.8-2.1-2.7-2.1-2.7h-1.2V7c0 .9-.8 1.6-1.6 1.6H6.3c-.8 0-1.4.6-1.4 1.4v2.6S4.7 14 8 14Z"
        stroke="#eab308"
        strokeWidth="1.25"
        fill="color-mix(in srgb, #eab308 20%, transparent)"
      />
    </svg>
  );
}

export function BoundCapacityMeter({
  analysis,
  className,
}: {
  analysis: BoundLimitsAnalysis;
  className?: string;
}) {
  const pct8 = bitPct(8);
  const pct16 = bitPct(16);
  const pct32 = bitPct(32);
  const pct64 = bitPct(64);
  const reg = analysis.charsetRegister;

  return (
    <figure
      className={cn('problem-bound-meter', className)}
      aria-label={`Integer bit-width capacity meter for ${analysis.subject}`}
    >
      <div className="problem-bound-meter__header">
        <span className="problem-bound-meter__title">Overflow scale</span>
      </div>

      <div className="problem-bound-meter__rows">
        {analysis.checkpoints.map((cp) => {
          const widthPct = bitPct(cp.bits);
          const StatusIcon = statusIconFor(cp.status);
          const meta = formatCheckpointMeta(cp, analysis.category);
          const peak = compactPeak(cp.peakFormatted);
          const badge = shortStatusLabel(cp.status, cp.statusLabel);

          return (
            <div
              key={cp.id}
              className="problem-bound-meter__row"
              data-checkpoint={cp.id}
              data-status={cp.status}
            >
              <div className="problem-bound-meter__row-meta">
                <span className="problem-bound-meter__row-label">
                  <span>{meta.label}</span>
                  {meta.formula ? (
                    <span className="problem-bound-meter__row-formula">{meta.formula}</span>
                  ) : null}
                </span>
                <span className="problem-bound-meter__row-right">
                  <span className="problem-bound-meter__peak">{peak}</span>
                  <span className="problem-bound-meter__status" data-status={cp.status}>
                    {cp.status !== 'safe-32' ? (
                      <StatusIcon className="problem-bound-meter__status-icon" aria-hidden />
                    ) : null}
                    <span>{badge}</span>
                  </span>
                </span>
              </div>
              <div className="problem-bound-meter__track" role="presentation">
                <div
                  className="problem-bound-meter__fill"
                  data-status={cp.status}
                  style={{ width: `${widthPct}%` }}
                />
                <span
                  className="problem-bound-meter__marker"
                  style={{ left: `${pct8}%` }}
                  title="8-bit signed limit (127)"
                />
                <span
                  className="problem-bound-meter__marker"
                  style={{ left: `${pct16}%` }}
                  title="16-bit signed limit (32,767)"
                />
                <span
                  className="problem-bound-meter__marker problem-bound-meter__marker--32"
                  style={{ left: `${pct32}%` }}
                  title="32-bit signed limit (2,147,483,647)"
                />
                <span
                  className="problem-bound-meter__marker problem-bound-meter__marker--64"
                  style={{ left: `${pct64}%` }}
                  title="64-bit signed limit (9.22 × 10¹⁸)"
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="problem-bound-meter__axis" aria-hidden>
        <span className="problem-bound-meter__axis-tick" style={{ left: `${pct8}%` }}>
          8b
        </span>
        <span className="problem-bound-meter__axis-tick" style={{ left: `${pct16}%` }}>
          16b
        </span>
        <span
          className="problem-bound-meter__axis-tick problem-bound-meter__axis-tick--32"
          style={{ left: `${pct32}%` }}
        >
          32b · 2.15B
        </span>
        <span
          className="problem-bound-meter__axis-tick problem-bound-meter__axis-tick--64"
          style={{ left: `${pct64}%` }}
        >
          64b · 9.22e18
        </span>
      </div>

      {reg ? (
        <div className="problem-bound-register" data-testid="bound-charset-register">
          <div className="problem-bound-register__meta">
            <span>Bitmask register</span>
            <span>{reg.slotLabel}</span>
          </div>
          <div className="problem-bound-register__cells" role="img" aria-label={reg.slotLabel}>
            {Array.from({ length: 32 }, (_, idx) => {
              const activeBins =
                reg.totalBits === 32
                  ? reg.usedBits
                  : Math.round((reg.usedBits / reg.totalBits) * 32);
              const used = idx < activeBins;
              return (
                <span
                  key={idx}
                  className={cn(
                    'problem-bound-register__cell',
                    used && 'problem-bound-register__cell--used',
                  )}
                />
              );
            })}
          </div>
          <code className="problem-bound-register__expr">{reg.exampleExpr}</code>
        </div>
      ) : null}
    </figure>
  );
}
