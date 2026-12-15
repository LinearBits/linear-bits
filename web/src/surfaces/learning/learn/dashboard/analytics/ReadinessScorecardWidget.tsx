import { useMemo } from 'react';
import { Award, Brain, Sparkles, Target, Zap } from 'lucide-react';
import type { AssessmentData, ProgressData } from '@/store/persistence';
import { computeReadinessPillars, NOT_ENOUGH_DATA } from './analyticsData';
import './dashboard-analytics.css';

export interface ReadinessScorecardProps {
  progress?: ProgressData;
  assessments?: AssessmentData;
}

export function ReadinessScorecardWidget({ progress, assessments }: ReadinessScorecardProps) {
  const { pillars, overallScore, tier } = useMemo(
    () => computeReadinessPillars(progress, assessments),
    [progress, assessments],
  );

  const getPillarIcon = (name: string) => {
    switch (name) {
      case 'Concept Accuracy':
        return <Target size={13} className="text-emerald-400" aria-hidden="true" />;
      case 'Mastery Coverage':
        return <Brain size={13} className="text-violet-400" aria-hidden="true" />;
      case 'Pacing & Speed':
        return <Zap size={13} className="text-amber-400" aria-hidden="true" />;
      default:
        return <Sparkles size={13} className="text-sky-400" aria-hidden="true" />;
    }
  };

  const getBarColor = (score: number) => {
    if (score >= 80) return 'linear-gradient(90deg, #10b981, #059669)';
    if (score >= 70) return 'linear-gradient(90deg, #6366f1, #4f46e5)';
    return 'linear-gradient(90deg, #f59e0b, #d97706)';
  };

  return (
    <div className="da-card" role="region" aria-label="Interview Readiness 4-Pillar Scorecard">
      <div className="da-head">
        <span className="da-title">
          <Award size={16} className="text-indigo-400" aria-hidden="true" />
          4-Pillar Readiness Scorecard
        </span>
        <span className="da-badge">{tier}</span>
      </div>

      <div className="da-readiness-grid">
        {pillars.map((pillar) => (
          <div key={pillar.name} className="da-pillar-item">
            <div className="da-pillar-header">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                {getPillarIcon(pillar.name)}
                <span className="truncate">{pillar.name}</span>
              </span>
              <strong className="font-mono text-ink">
                {pillar.score === null ? '—' : `${pillar.score}%`}
              </strong>
            </div>

            <div className="da-pillar-bar">
              <div
                className="da-pillar-bar-fill"
                style={{
                  width: `${pillar.score ?? 0}%`,
                  background: getBarColor(pillar.score ?? 0),
                }}
              />
            </div>

            <span className="text-xs text-ink3 leading-tight">
              {pillar.rating} · {pillar.description}
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t border-edge text-ink3">
        <span>
          Overall Index:{' '}
          <strong className="text-ink">
            {overallScore === null ? NOT_ENOUGH_DATA : `${overallScore}/100`}
          </strong>
        </span>
      </div>
    </div>
  );
}
