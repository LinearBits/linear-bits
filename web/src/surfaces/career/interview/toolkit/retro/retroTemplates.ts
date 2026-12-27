/** Ready column sets for the retro board. */
import type { RetroColumn } from './retroLogic';

type RetroCategory = 'sprint' | 'event' | 'interview';

export const RETRO_CATEGORIES = [
  { id: 'sprint', label: 'Every sprint' },
  { id: 'event', label: 'One-time events' },
  { id: 'interview', label: 'Interviews' },
] as const;

const VIOLET = 'oklch(0.62 0.16 280)';
const PINK = 'oklch(0.66 0.17 350)';

/** Column colors for a set the host wrote, in order. */
export const RETRO_ACCENTS: readonly string[] = [
  'var(--good)',
  'var(--warn)',
  'var(--accent)',
  VIOLET,
  'var(--bad)',
  PINK,
];

export interface RetroTemplate {
  id: string;
  label: string;
  blurb: string;
  category: RetroCategory;
  columns: Omit<RetroColumn, 'id'>[];
}

export const RETRO_TEMPLATES: RetroTemplate[] = [
  {
    id: 'start-stop-continue',
    label: 'Start · Stop · Continue',
    blurb: 'The classic: what to begin, what to drop, what to keep.',
    category: 'sprint',
    columns: [
      { title: 'Start', hint: 'Things we should begin doing', accent: 'var(--good)' },
      { title: 'Stop', hint: 'Things that are not working', accent: 'var(--bad)' },
      { title: 'Continue', hint: 'Things worth keeping', accent: 'var(--accent)' },
    ],
  },
  {
    id: 'went-well',
    label: 'Went well · Improve · Ideas',
    blurb: 'Celebrate, then fix, then dream.',
    category: 'sprint',
    columns: [
      { title: 'What went well', hint: 'Wins and good surprises', accent: 'var(--good)' },
      { title: 'What to improve', hint: 'Friction and misses', accent: 'var(--warn)' },
      { title: 'Ideas', hint: 'Experiments to try next', accent: VIOLET },
    ],
  },
  {
    id: 'glad-sad-mad',
    label: 'Glad · Sad · Mad',
    blurb: 'Lead with how the team felt.',
    category: 'sprint',
    columns: [
      { title: 'Glad', hint: 'What made you happy', accent: 'var(--good)' },
      { title: 'Sad', hint: 'What disappointed you', accent: 'var(--accent)' },
      { title: 'Mad', hint: 'What frustrated you', accent: 'var(--bad)' },
    ],
  },
  {
    id: '4ls',
    label: '4 Ls',
    blurb: 'Liked, learned, lacked, longed for.',
    category: 'sprint',
    columns: [
      { title: 'Liked', hint: 'What you enjoyed', accent: 'var(--good)' },
      { title: 'Learned', hint: 'New knowledge or skills', accent: VIOLET },
      { title: 'Lacked', hint: 'What was missing', accent: 'var(--warn)' },
      { title: 'Longed for', hint: 'What you wished for', accent: PINK },
    ],
  },
  {
    id: 'sailboat',
    label: 'Sailboat',
    blurb: 'Wind pushes us, anchors hold us back, rocks ahead, the island we sail to.',
    category: 'sprint',
    columns: [
      { title: 'Wind', hint: 'What is pushing us forward', accent: 'var(--accent)' },
      { title: 'Anchors', hint: 'What is slowing us down', accent: 'var(--text-3)' },
      { title: 'Rocks', hint: 'Risks ahead', accent: 'var(--bad)' },
      { title: 'Island', hint: 'The goal we are sailing to', accent: 'var(--good)' },
    ],
  },
  {
    id: 'interview-debrief',
    label: 'Interview debrief',
    blurb: 'Panel debrief: strengths, concerns, open questions, follow-ups.',
    category: 'interview',
    columns: [
      { title: 'Strengths', hint: 'Evidence the candidate is strong', accent: 'var(--good)' },
      { title: 'Concerns', hint: 'Gaps and red flags observed', accent: 'var(--bad)' },
      { title: 'Open questions', hint: 'What we still need to learn', accent: 'var(--warn)' },
      { title: 'Follow-ups', hint: 'Next-round focus and references', accent: VIOLET },
    ],
  },
  {
    id: 'daki',
    label: 'Drop · Add · Keep · Improve',
    blurb: 'For the tools and habits a team has collected over time.',
    category: 'sprint',
    columns: [
      { title: 'Drop', hint: 'Costs more than it gives', accent: 'var(--bad)' },
      { title: 'Add', hint: 'Something new worth a try', accent: 'var(--good)' },
      { title: 'Keep', hint: 'Would miss it if it went', accent: 'var(--accent)' },
      { title: 'Improve', hint: 'Right idea, needs work', accent: 'var(--warn)' },
    ],
  },
  {
    id: 'rose-thorn-bud',
    label: 'Rose · Thorn · Bud',
    blurb: 'A gentle start for a new team, or a short week.',
    category: 'sprint',
    columns: [
      { title: 'Rose', hint: 'Something that went well', accent: 'var(--good)' },
      { title: 'Thorn', hint: 'Something that hurt', accent: 'var(--bad)' },
      { title: 'Bud', hint: 'Something about to grow', accent: 'var(--accent)' },
    ],
  },
  {
    id: 'what-now-what',
    label: 'What · So what · Now what',
    blurb: 'Facts first, meaning second, action last.',
    category: 'sprint',
    columns: [
      { title: 'What happened', hint: 'Only what a camera would see', accent: 'var(--accent)' },
      { title: 'So what', hint: 'Why it matters and to whom', accent: 'var(--warn)' },
      { title: 'Now what', hint: 'One step we can take this week', accent: 'var(--good)' },
    ],
  },
  {
    id: 'incident-review',
    label: 'Incident review',
    blurb: 'A blameless look back at an outage, from first sign to follow-up.',
    category: 'event',
    columns: [
      { title: 'What we saw', hint: 'Alerts, times and customer reports', accent: 'var(--accent)' },
      { title: 'What helped', hint: 'Made it shorter or smaller', accent: 'var(--good)' },
      {
        title: 'What got in the way',
        hint: 'Missing access, alerts or docs',
        accent: 'var(--bad)',
      },
      { title: 'Where we got lucky', hint: 'Would have made it worse', accent: 'var(--warn)' },
      { title: 'Follow-ups', hint: 'Fixes with an owner and a date', accent: VIOLET },
    ],
  },
  {
    id: 'project-premortem',
    label: 'Project pre-mortem',
    blurb: 'Before a launch: imagine it failed, then say why.',
    category: 'event',
    columns: [
      {
        title: 'It failed because',
        hint: 'Write it as if it already happened',
        accent: 'var(--bad)',
      },
      { title: 'Early signs', hint: 'What we would notice first', accent: 'var(--warn)' },
      { title: 'We can prevent it by', hint: 'Cheap to do this week', accent: 'var(--good)' },
      { title: 'Accept the risk', hint: 'Known, and not worth fixing', accent: 'var(--text-3)' },
    ],
  },
  {
    id: 'hopes-and-fears',
    label: 'Hopes · Fears · Asks',
    blurb: 'For a kickoff, a reorganization or a new teammate.',
    category: 'event',
    columns: [
      { title: 'Hopes', hint: 'What a good outcome looks like', accent: 'var(--good)' },
      { title: 'Fears', hint: 'What keeps you up about it', accent: 'var(--warn)' },
      { title: 'Asks', hint: 'What you need from the others', accent: 'var(--accent)' },
    ],
  },
  {
    id: 'mock-interview-review',
    label: 'Mock interview review',
    blurb: 'After a practice round, filled in by both sides.',
    category: 'interview',
    columns: [
      { title: 'Keep doing', hint: 'Worked, do it again next time', accent: 'var(--good)' },
      { title: 'Try next time', hint: 'One change, small enough to do', accent: 'var(--accent)' },
      { title: 'Got stuck on', hint: 'The exact moment, not the topic', accent: 'var(--warn)' },
      { title: 'Study next', hint: 'Pattern, story or concept to review', accent: VIOLET },
    ],
  },
];
