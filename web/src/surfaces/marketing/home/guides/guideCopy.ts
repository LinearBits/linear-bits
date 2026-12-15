import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import type { SeoRouteKey } from '@/lib/seo/routes';

export const GUIDE_FIRST_ROOM_HREF =
  '/start?utm_source=seo&utm_medium=organic&utm_campaign=seo#room';

export type GuideKey = 'why-you-forget' | 'spaced-repetition' | 'anki-vs-memory-room';

export type GuideCopy = {
  key: GuideKey;
  seoKey: SeoRouteKey;
  eyebrow: string;
  h1: string;
  lede: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
  related: readonly { key: GuideKey; label: string }[];
  ctaLabel: typeof PRIMARY_CTA;
};

export const GUIDES: readonly GuideCopy[] = [
  {
    key: 'why-you-forget',
    seoKey: 'why-you-forget',
    eyebrow: 'The blank-page problem',
    h1: 'Why you forget problems you already solved',
    lede: 'You closed the editor last week knowing the move. Today the page is blank. That is not a talent gap. It is how memory works when practice only trains recognition.',
    sections: [
      {
        heading: 'Recognition is cheap. Interviews ask for recall.',
        paragraphs: [
          'Reading a solution you already “know” feels like progress. The shape is on screen, so the brain confirms it. An interview takes the notes away. The same problem then asks you to produce the move, not notice it.',
          'That is why a finished list can still fail a mock. The list trained recognition. The room trains retrieval: walk the cue, hide the notes, rebuild the code, then come back later today, in days, and in weeks.',
        ],
      },
      {
        heading: 'Forgetting starts as soon as you stop retrieving.',
        paragraphs: [
          'A pattern you solved once begins to fade as soon as you stop producing it. Cramming more problems delays the feeling and does not schedule the return. Spaced retrieval is the schedule: a short attempt at the point you would start to lose the move.',
          'LinearBits puts each pattern in a place you can picture, then takes the notes away. The first room is public. No account. Five minutes.',
        ],
      },
      {
        heading: 'What to do this week.',
        paragraphs: [
          'Walk one room. Hide the notes. Attempt the rebuild. That is a retrieval, not a new problem. Come back later today while the walk is still warm. If the interview is in two to eight weeks, retrieve the patterns you already solved instead of adding another list.',
          'Sign in to run your code; every account gets a few sandbox runs a day. Pro is only when that daily limit would pause a study block. The review schedule and the difference between a card and a room are on the pages linked below.',
        ],
      },
    ],
    related: [
      { key: 'spaced-repetition', label: 'Spaced repetition for coding interviews' },
      { key: 'anki-vs-memory-room', label: 'Anki vs a memory room for DSA' },
    ],
    ctaLabel: PRIMARY_CTA,
  },
  {
    key: 'spaced-repetition',
    seoKey: 'spaced-repetition',
    eyebrow: 'A schedule that survives the week',
    h1: 'Spaced repetition for coding interviews',
    lede: 'A daily grind that restarts every Monday is not a plan. Interview prep needs a review ladder that comes back after you forget — later today, then in days, then in weeks.',
    sections: [
      {
        heading: 'The ladder, not another 300-problem list.',
        paragraphs: [
          'Spaced repetition is the decision to retrieve a pattern at expanding gaps. The first return is the same day, while the walk is still warm. The next returns sit on the forgetting curve, not on a calendar you will abandon.',
          'LinearBits uses that ladder on rooms, not on front/back cards. You walk the room, rebuild the code notes-away, and the schedule brings the same move back before interview day is blank.',
        ],
      },
      {
        heading: 'Use it on a deadline.',
        paragraphs: [
          'If the loop is in two to eight weeks, the job is retrieval of what you already solved — not a new dump of problems. Walk one room. Come back later today. Keep the daily limit from stopping a four-hour block if you stay.',
          'The first room needs no account. Sign in to run your code; every account gets a few sandbox runs a day. Pro is only when that daily limit would pause a study session.',
        ],
      },
      {
        heading: 'A calendar you will abandon is not spacing.',
        paragraphs: [
          'A Sunday plan that lists thirty problems is a hope. Spacing is a due card: the same move, notes away, at the next gap. LinearBits puts that due on the room you already walked, not on a new title you have not retrieved.',
          'If a Monday restart keeps happening, shorten the first return. Later today beats next week. Then let days and weeks open only after a successful rebuild.',
        ],
      },
    ],
    related: [
      { key: 'why-you-forget', label: 'Why you forget problems you already solved' },
      { key: 'anki-vs-memory-room', label: 'Anki vs a memory room for DSA' },
    ],
    ctaLabel: PRIMARY_CTA,
  },
  {
    key: 'anki-vs-memory-room',
    seoKey: 'anki-vs-memory-room',
    eyebrow: 'Cards name. Rooms make you write.',
    h1: 'Anki vs a memory room for DSA',
    lede: 'A flashcard can name Two Pointers. It does not make you write the move with the notes away. A memory room is a spatial cue plus a rebuild, on the same spacing ladder you already trust.',
    sections: [
      {
        heading: 'Keep the schedule. Change the cue.',
        paragraphs: [
          'FSRS and similar schedulers are good at when to ask. They are weak at what “correct” means for code. A named pattern on the front of a card is recognition. An interview asks you to produce the invariant and the loop.',
          'A room gives the cue a place you can walk. Hide the notes. Attempt the rebuild. Grade the attempt. Then let the same schedule — later today, days, weeks — bring that room back.',
        ],
      },
      {
        heading: 'Serious, not a game overlay.',
        paragraphs: [
          'The city, the rooms, and the notes-away question are the memory system. Games are optional drills. If you already use a deck, keep it for names and definitions. Put the algorithm moves in a room you can picture.',
          'The first room is public. Try the method before you decide whether a card or a room is the right cue for the next pattern.',
        ],
      },
      {
        heading: 'Keep Anki for names. Put the move in a room.',
        paragraphs: [
          'Definitions, complexity labels, and language syntax stay fine as cards. The loop invariant, the pointer motion, and the base case belong in a place you can walk, then write with the notes away.',
          'If a card has been easy for a month and you still blank at the keyboard, the cue was the name. Change the cue. The first room shows the method in five minutes.',
        ],
      },
    ],
    related: [
      { key: 'why-you-forget', label: 'Why you forget problems you already solved' },
      { key: 'spaced-repetition', label: 'Spaced repetition for coding interviews' },
    ],
    ctaLabel: PRIMARY_CTA,
  },
];

export function guideByKey(key: GuideKey): GuideCopy {
  const guide = GUIDES.find((entry) => entry.key === key);
  if (!guide) throw new Error(`Unknown guide: ${key}`);
  return guide;
}
