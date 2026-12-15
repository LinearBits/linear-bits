type MlModuleGroup = 'Study planning' | 'Search & quality' | 'Operations';

type MlModuleSpec = {
  id: string;
  label: string;
  group: MlModuleGroup;
  summary: string;
  sample: () => Record<string, unknown>;
};

const DAY_MS = 86_400_000;
const ANCHOR = Date.parse('2026-11-01T09:00:00Z');

function isoDaysAgo(days: number, hourOffset = 0): string {
  return new Date(ANCHOR - days * DAY_MS + hourOffset * 3_600_000).toISOString();
}

function dayString(daysAgo: number): string {
  return isoDaysAgo(daysAgo).slice(0, 10);
}

/** 28 days of signups with a weekday rhythm, one spike and one drop. */
function sampleSeries() {
  return Array.from({ length: 28 }, (_, index) => {
    const daysAgo = 27 - index;
    const weekday = new Date(ANCHOR - daysAgo * DAY_MS).getUTCDay();
    const base = weekday === 0 || weekday === 6 ? 28 : 42;
    const wobble = ((index * 7) % 5) - 2;
    const value = index === 20 ? base * 3 : index === 11 ? 4 : base + wobble;
    return { date: dayString(daysAgo), value };
  });
}

export const ML_MODULES: readonly MlModuleSpec[] = [
  {
    id: 'study_time',
    label: 'Study time',
    group: 'Study planning',
    summary: 'Personal best study hours of the week, smoothed toward the global rhythm.',
    sample: () => ({
      timestamps: Array.from({ length: 14 }, (_, i) => isoDaysAgo(i * 2, 10 + (i % 3))),
      tz_offset_minutes: 120,
    }),
  },
  {
    id: 'plan_pacing',
    label: 'Plan pacing',
    group: 'Study planning',
    summary: 'Prep-plan completion ETA with a p10–p90 band and on-track odds.',
    sample: () => ({
      total_items: 40,
      completed_at: [30, 28, 27, 24, 21, 20, 18, 15, 12, 10, 7, 5, 3, 1].map((d) => isoDaysAgo(d)),
      started_at: isoDaysAgo(31),
      target_date: '2026-12-15',
      today: dayString(0),
    }),
  },
  {
    id: 'neardup',
    label: 'Near-duplicates',
    group: 'Search & quality',
    summary: 'Compare a batch of text samples for near-duplicates.',
    // Texts 0 and 1 differ in two words (word-3-shingle Jaccard ≈ 0.83), so they
    // pair at 0.5; a reworded paraphrase shares too few shingles to show one.
    sample: () => ({
      texts: [
        'When I press Run on Two Sum the button keeps spinning forever and the output panel never shows any result for my Python code.',
        'When I press Run on Two Sum the button keeps spinning forever and the output panel never shows any result for my Java solution.',
        'Please add dark mode to the memory palace walk view.',
      ],
      threshold: 0.5,
    }),
  },
  {
    id: 'anomaly',
    label: 'Anomaly detection',
    group: 'Operations',
    summary: 'Seasonal robust z-scores and level shifts on a daily metric series.',
    sample: () => ({ series: sampleSeries(), metric: 'signups' }),
  },
];

export function mlModuleSpec(id: string): MlModuleSpec | undefined {
  return ML_MODULES.find((spec) => spec.id === id);
}
