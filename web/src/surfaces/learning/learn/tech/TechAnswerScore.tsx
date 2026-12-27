import type { SkillAnswerEvaluationResult } from '@/platform/api/techPrepApi';

/** The grade a practice answer earned, announced when it arrives. */
export function TechAnswerScore({ evaluation }: { evaluation: SkillAnswerEvaluationResult }) {
  return (
    <div
      role="status"
      className="mt-3 space-y-1.5 rounded border border-edge bg-panel2/60 p-2.5 text-xs"
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm font-bold text-ink">{evaluation.score}/100</span>
        <span className="tech-cmdk-badge is-accent">{evaluation.verdict}</span>
      </div>
      <p className="text-ink2">{evaluation.feedback}</p>
      {evaluation.missedPoints.length > 0 ? (
        <p className="text-2xs text-ink3">
          Add next time: {evaluation.missedPoints.slice(0, 2).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
