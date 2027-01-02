import { clamp } from '@/lib/utils/clamp';

export type InterviewPresetId = 'speed-20' | 'screen-30' | 'standard-45' | 'deep-60';

export interface InterviewPhaseSpec {
  readonly id: 'clarify' | 'approach' | 'code' | 'verify';
  readonly label: string;
  readonly shortLabel: string;
  readonly guidance: string;
  /** Fraction of total duration allocated to this phase (sums to 1). */
  readonly share: number;
}

export interface InterviewPreset {
  readonly id: InterviewPresetId;
  readonly label: string;
  readonly durationMinutes: number;
  readonly description: string;
}

export const INTERVIEW_PRESETS: readonly InterviewPreset[] = [
  {
    id: 'speed-20',
    label: '20m Warm-Up',
    durationMinutes: 20,
    description: 'Fast pattern recognition and clean coding pass.',
  },
  {
    id: 'screen-30',
    label: '30m Phone Screen',
    durationMinutes: 30,
    description: 'Classic recruiter/engineer coding screen pacing.',
  },
  {
    id: 'standard-45',
    label: '45m Onsite Round',
    durationMinutes: 45,
    description: 'Standard FAANG coding loop with clarify, design, code, and dry-run.',
  },
  {
    id: 'deep-60',
    label: '60m Hard / Follow-Up',
    durationMinutes: 60,
    description: 'Deep algorithm round with optimization follow-ups and proofs.',
  },
];

export const INTERVIEW_PHASES: readonly InterviewPhaseSpec[] = [
  {
    id: 'clarify',
    label: 'Clarify & Constraints',
    shortLabel: 'Clarify',
    guidance: 'Restate the problem, confirm input bounds, edge cases, and output format.',
    share: 0.12,
  },
  {
    id: 'approach',
    label: 'Approach & Complexity',
    shortLabel: 'Approach',
    guidance: 'Pitch brute force first, then prove optimal time/space trade-offs aloud.',
    share: 0.22,
  },
  {
    id: 'code',
    label: 'Clean Implementation',
    shortLabel: 'Code',
    guidance: 'Write modular code while narrating invariants and pointer updates.',
    share: 0.46,
  },
  {
    id: 'verify',
    label: 'Dry-Run & Edge Cases',
    shortLabel: 'Verify',
    guidance: 'Trace a non-trivial example line by line, then stress empty/boundary inputs.',
    share: 0.2,
  },
];

export interface PhaseTimelineEntry {
  readonly spec: InterviewPhaseSpec;
  readonly startSec: number;
  readonly endSec: number;
  readonly durationSec: number;
}

export interface InterviewPhaseState {
  readonly current: PhaseTimelineEntry;
  readonly currentIndex: number;
  readonly timeline: readonly PhaseTimelineEntry[];
  readonly elapsedSec: number;
  readonly remainingSec: number;
  readonly progressPct: number;
  readonly phaseRemainingSec: number;
  readonly isOvertime: boolean;
  readonly urgency: 'calm' | 'warning' | 'critical' | 'overtime';
}

export function buildPhaseTimeline(totalMinutes: number): readonly PhaseTimelineEntry[] {
  const totalSec = Math.max(60, Math.round(totalMinutes * 60));
  let cursor = 0;
  return INTERVIEW_PHASES.map((spec, idx) => {
    const isLast = idx === INTERVIEW_PHASES.length - 1;
    const durationSec = isLast ? Math.max(1, totalSec - cursor) : Math.round(totalSec * spec.share);
    const startSec = cursor;
    const endSec = startSec + durationSec;
    cursor = endSec;
    return { spec, startSec, endSec, durationSec };
  });
}

export function computeInterviewPhaseState(
  totalMinutes: number,
  elapsedSecInput: number,
): InterviewPhaseState {
  const totalSec = Math.max(60, Math.round(totalMinutes * 60));
  const elapsedSec = Math.max(0, Math.floor(elapsedSecInput));
  const timeline = buildPhaseTimeline(totalMinutes);
  const remainingSec = Math.max(0, totalSec - elapsedSec);
  const isOvertime = elapsedSec > totalSec;

  let currentIndex = timeline.length - 1;
  for (let i = 0; i < timeline.length; i++) {
    if (elapsedSec < timeline[i]!.endSec) {
      currentIndex = i;
      break;
    }
  }
  const current = timeline[currentIndex]!;
  const phaseRemainingSec = Math.max(0, current.endSec - elapsedSec);
  const progressPct = clamp(Math.round((elapsedSec / totalSec) * 100), 0, 100);

  let urgency: InterviewPhaseState['urgency'] = 'calm';
  if (isOvertime) urgency = 'overtime';
  else if (remainingSec <= Math.min(300, Math.round(totalSec * 0.12))) urgency = 'critical';
  else if (remainingSec <= Math.min(600, Math.round(totalSec * 0.25))) urgency = 'warning';

  return {
    current,
    currentIndex,
    timeline,
    elapsedSec,
    remainingSec,
    progressPct,
    phaseRemainingSec,
    isOvertime,
    urgency,
  };
}

export function formatTimerClock(secondsInput: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(secondsInput)));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type RubricAxisId = 'problemSolving' | 'coding' | 'edgeCases' | 'communication';

export interface RubricAxis {
  readonly id: RubricAxisId;
  readonly label: string;
  readonly prompt: string;
}

export const INTERVIEW_RUBRIC_AXES: readonly RubricAxis[] = [
  {
    id: 'problemSolving',
    label: 'Problem Solving',
    prompt: 'Identified optimal pattern and justified time/space complexity without major hints.',
  },
  {
    id: 'coding',
    label: 'Coding Fluency',
    prompt: 'Translated algorithm into clean, idiomatic, bug-free code smoothly.',
  },
  {
    id: 'edgeCases',
    label: 'Edge Cases & Dry-Run',
    prompt: 'Proactively tested empty, single-element, duplicate, and boundary inputs.',
  },
  {
    id: 'communication',
    label: 'Communication',
    prompt: 'Clarified assumptions early and narrated invariants clearly while coding.',
  },
];

export type RubricScores = Record<RubricAxisId, 1 | 2 | 3 | 4>;

export interface InterviewRubricVerdict {
  readonly average: number;
  readonly signal: 'Strong Hire' | 'Hire' | 'Lean Hire' | 'Needs Practice';
  readonly tone: 'good' | 'accent' | 'warn' | 'bad';
  readonly weakestAxis: RubricAxis;
  readonly summary: string;
}

export function evaluateInterviewRubric(scores: RubricScores): InterviewRubricVerdict {
  const values = INTERVIEW_RUBRIC_AXES.map((axis) => ({
    axis,
    score: scores[axis.id],
  }));
  const sum = values.reduce((acc, item) => acc + item.score, 0);
  const average = Math.round((sum / values.length) * 10) / 10;

  let weakest = values[0]!;
  for (const item of values) {
    if (item.score < weakest.score) weakest = item;
  }

  let signal: InterviewRubricVerdict['signal'] = 'Needs Practice';
  let tone: InterviewRubricVerdict['tone'] = 'bad';
  if (average >= 3.5 && weakest.score >= 3) {
    signal = 'Strong Hire';
    tone = 'good';
  } else if (average >= 3.0 && weakest.score >= 2) {
    signal = 'Hire';
    tone = 'accent';
  } else if (average >= 2.2) {
    signal = 'Lean Hire';
    tone = 'warn';
  }

  const summary =
    signal === 'Strong Hire'
      ? `Interview-ready execution (${average}/4). Keep timing sharp under unseen twists.`
      : `Next highest-leverage focus: ${weakest.axis.label} (${weakest.score}/4) — ${weakest.axis.prompt}`;

  return {
    average,
    signal,
    tone,
    weakestAxis: weakest.axis,
    summary,
  };
}

export function formatInterviewDebriefMarkdown(params: {
  problemTitle: string;
  presetLabel: string;
  elapsedSec: number;
  scores: RubricScores;
  clarifyingChecked: number;
  clarifyingTotal: number;
  edgeCasesChecked: number;
  edgeCasesTotal: number;
  notes?: string;
}): string {
  const verdict = evaluateInterviewRubric(params.scores);
  const lines = [
    `# Mock Debrief — ${params.problemTitle}`,
    `- Format: ${params.presetLabel} · Elapsed: ${formatTimerClock(params.elapsedSec)}`,
    `- Self-Signal: **${verdict.signal}** (${verdict.average}/4)`,
    `- Clarifying checks: ${params.clarifyingChecked}/${params.clarifyingTotal} · Edge cases verified: ${params.edgeCasesChecked}/${params.edgeCasesTotal}`,
    '',
    '## Rubric Breakdown',
    ...INTERVIEW_RUBRIC_AXES.map((axis) => `- ${axis.label}: ${params.scores[axis.id]}/4`),
    '',
    `## Next Focus`,
    verdict.summary,
  ];
  if (params.notes?.trim()) {
    lines.push('', '## Key Takeaway', params.notes.trim());
  }
  return lines.join('\n');
}
