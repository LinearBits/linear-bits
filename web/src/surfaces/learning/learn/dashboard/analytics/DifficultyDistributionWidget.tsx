import { useMemo } from 'react';
import { BarChart3Icon, CheckCircle2Icon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { computeDifficultyDistribution } from './analyticsData';
import './dashboard-analytics.css';

export interface DifficultyDistributionProps {
  catalog?: Catalog | undefined;
  progress?: ProgressData | undefined;
}

export function DifficultyDistributionWidget({ catalog, progress }: DifficultyDistributionProps) {
  const { easy, medium, hard } = useMemo(
    () => computeDifficultyDistribution(catalog, progress),
    [catalog, progress],
  );

  const totalSolved = easy.solved + medium.solved + hard.solved;
  const totalAvailable = easy.total + medium.total + hard.total;

  // Nothing solved is an empty track, not an even three-way split.
  const easyPct = totalSolved > 0 ? (easy.solved / totalSolved) * 100 : 0;
  const medPct = totalSolved > 0 ? (medium.solved / totalSolved) * 100 : 0;
  const hardPct = totalSolved > 0 ? (hard.solved / totalSolved) * 100 : 0;

  return (
    <div className="da-card" role="region" aria-label="Difficulty Distribution Breakdown">
      <div className="da-head">
        <span className="da-title">
          <BarChart3Icon size={16} className="text-accent" aria-hidden="true" />
          Difficulty Distribution
        </span>
        <span className="da-badge">{totalSolved} Solved Total</span>
      </div>

      <div className="flex flex-col gap-2">
        {/* Segmented Progress Bar */}
        <div className="da-diff-bar" aria-hidden="true">
          <div
            className="da-diff-segment"
            style={{ width: `${easyPct}%`, background: 'var(--good)' }}
            title={`Easy: ${easy.solved}`}
          />
          <div
            className="da-diff-segment"
            style={{ width: `${medPct}%`, background: 'var(--warn)' }}
            title={`Medium: ${medium.solved}`}
          />
          <div
            className="da-diff-segment"
            style={{ width: `${hardPct}%`, background: 'var(--bad)' }}
            title={`Hard: ${hard.solved}`}
          />
        </div>

        {/* Breakdown Legend */}
        <div className="da-diff-legend">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-good inline-block" />
            <span>
              Easy: <strong>{easy.solved}</strong>
              <span className="text-ink3 text-[12px] ms-1">/{easy.total}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-warn inline-block" />
            <span>
              Medium: <strong>{medium.solved}</strong>
              <span className="text-ink3 text-[12px] ms-1">/{medium.total}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-bad inline-block" />
            <span>
              Hard: <strong>{hard.solved}</strong>
              <span className="text-ink3 text-[12px] ms-1">/{hard.total}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[12px] pt-2 border-t border-edge text-ink3">
        <span className="flex items-center gap-1">
          <CheckCircle2Icon size={12} className="text-accent" aria-hidden="true" />
          Balanced target: 60% Medium focus
        </span>
        <span className="font-mono text-ink2 tabular-nums">
          {Math.round((totalSolved / Math.max(1, totalAvailable)) * 100)}% coverage
        </span>
      </div>
    </div>
  );
}
