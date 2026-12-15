import type {
  InterviewQuestion,
  RubricCriterion,
  Recommendation,
} from '@/platform/api/interviewApi';
import type { InterviewBrief } from '@/lib/interview/interviewLaunch';
import type { RubricScore } from './scoreRubric';
import type { Coverage } from './questionCoverage';
import { groupNotesByQuestion, type NoteEntry } from './noteEntries';
import { formatBeat } from '../../clockFormat';

export interface DebriefInput {
  brief?: Partial<InterviewBrief> | null;
  questions: InterviewQuestion[];
  rubric: RubricCriterion[];
  score: RubricScore;
  coverage: Coverage;
  recommendation: Recommendation;
  entries?: NoteEntry[];
  freeNotes?: string;
  beats?: { at: number; kind: string; label: string }[];
  /**
   * Group notes under the question they answer (with an "Unlinked" bucket).
   * Defaults on: grouping only kicks in when at least one note is question-linked,
   * so sessions with no links keep the flat timeline.
   */
  groupNotesByQuestion?: boolean;
}

const RECOMMENDATION_LABELS: Record<Recommendation, string> = {
  strong_hire: 'Strong hire',
  hire: 'Hire',
  lean_hire: 'Lean hire',
  no_hire: 'No hire',
  '': 'Not selected',
};

function recommendationLabel(recommendation: Recommendation): string {
  return RECOMMENDATION_LABELS[recommendation] ?? 'Not selected';
}

export interface DebriefSummary {
  /** '3.8/5' once anything is scored, '—' before. */
  scoreLabel: string;
  unscoredCount: number;
  totalCriteria: number;
  /** '7/10 asked'. */
  coverageLabel: string;
  recommendationLabel: string;
  /** Every criterion scored and a recommendation picked — the writeup is done. */
  complete: boolean;
}

/** Compact debrief status for the workspace strip — what is left before the writeup is done. */
export function summarizeDebrief(
  input: Pick<DebriefInput, 'rubric' | 'score' | 'coverage' | 'recommendation'>,
): DebriefSummary {
  const { rubric, score, coverage, recommendation } = input;
  const unscoredCount = rubric.filter((criterion) => !(criterion.score > 0)).length;
  return {
    scoreLabel: score.scoredCount > 0 ? `${score.weighted.toFixed(1)}/5` : '—',
    unscoredCount,
    totalCriteria: rubric.length,
    coverageLabel: `${coverage.asked}/${coverage.total} asked`,
    recommendationLabel: recommendationLabel(recommendation),
    complete: rubric.length > 0 && unscoredCount === 0 && recommendation !== '',
  };
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
}

export function buildDebrief(input: DebriefInput): string {
  const { brief, questions, rubric, score, coverage, recommendation } = input;
  const entries = input.entries ?? [];
  const freeNotes = (input.freeNotes ?? '').trim();
  const beats = input.beats ?? [];

  const candidate = brief?.candidate?.trim() || 'Candidate';
  const role = brief?.role?.trim() || 'Role';
  const company = brief?.company?.trim() || 'Company';

  const lines: string[] = [];

  lines.push('# Interview Debrief');
  lines.push('');
  lines.push(`${candidate} — ${role} @ ${company}`);
  lines.push('');

  // Summary
  lines.push('## Summary');
  lines.push('');
  lines.push(`- Recommendation: ${recommendationLabel(recommendation)}`);
  // An unscored rubric is not a zero. The exported debrief is what a hiring
  // panel reads, and "0.0/5 (0%)" for an interview nobody scored reads as a
  // failing candidate — while the Scorecard below correctly says "not scored".
  // `scoreLabel` above already guards this way; the export did not.
  lines.push(
    score.scoredCount > 0
      ? `- Weighted score: ${score.weighted.toFixed(1)}/5 (${score.percent}%)`
      : '- Weighted score: not scored',
  );
  lines.push(`- Coverage: ${coverage.asked}/${coverage.total} asked (${coverage.percent}%)`);
  lines.push('');

  // Scorecard
  lines.push('## Scorecard');
  lines.push('');
  const scored = rubric.filter((criterion) => criterion.score > 0);
  if (scored.length === 0) {
    lines.push('_Rubric not scored._');
  } else {
    lines.push('| Criterion | Score | Comment |');
    lines.push('| --- | --- | --- |');
    for (const criterion of scored) {
      lines.push(
        `| ${escapeCell(criterion.label)} | ${criterion.score}/5 | ${escapeCell(criterion.comment)} |`,
      );
    }
  }
  lines.push('');

  // Coverage
  lines.push('## Coverage');
  lines.push('');
  if (coverage.byCategory.length === 0) {
    lines.push('_No questions._');
  } else {
    for (const cat of coverage.byCategory) {
      lines.push(`- ${cat.category}: ${cat.asked}/${cat.total}`);
    }
  }
  lines.push('');

  // Questions asked
  lines.push('## Questions asked');
  lines.push('');
  const asked = questions.filter((q) => q.asked);
  if (asked.length === 0) {
    lines.push('_None asked._');
  } else {
    for (const q of asked) {
      lines.push(`- ${q.text}`);
    }
  }
  lines.push('');

  // Notes
  lines.push('## Notes');
  lines.push('');
  const noteLine = (entry: NoteEntry) => `- [${formatBeat(entry.at)}] (${entry.tag}) ${entry.text}`;
  if (entries.length === 0 && !freeNotes) {
    lines.push('_No notes._');
  } else {
    const threads =
      input.groupNotesByQuestion === false ? [] : groupNotesByQuestion(entries, questions);
    const hasLinked = threads.some((t) => t.questionId !== null);
    if (hasLinked) {
      threads.forEach((thread, i) => {
        if (i > 0) lines.push('');
        lines.push(`### ${thread.question ?? 'Unlinked'}`);
        for (const entry of thread.entries) lines.push(noteLine(entry));
      });
      if (freeNotes) {
        lines.push('');
        lines.push(freeNotes);
      }
    } else {
      for (const entry of entries) lines.push(noteLine(entry));
      if (freeNotes) {
        if (entries.length > 0) lines.push('');
        lines.push(freeNotes);
      }
    }
  }
  lines.push('');

  // Timeline
  lines.push('## Timeline');
  lines.push('');
  if (beats.length === 0) {
    lines.push('_No timeline events._');
  } else {
    for (const beat of beats) {
      lines.push(`- [${formatBeat(beat.at)}] ${beat.kind}: ${beat.label}`);
    }
  }

  return lines.join('\n');
}
