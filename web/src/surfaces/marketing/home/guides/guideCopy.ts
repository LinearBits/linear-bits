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
    eyebrow: 'Coding interview practice',
    h1: 'Why you forget problems you already solved',
    lede: 'Last week you solved Two Sum. Today you recognize the problem, but you can’t remember what goes in the hash map. Start by finding the first step you can’t explain.',
    sections: [
      {
        heading: 'Find the first missing step',
        paragraphs: [
          'Reading a familiar solution gives you clues that a blank editor leaves out. Close the solution and describe what you would do with the first number.',
          'For Two Sum, suppose the target is 9 and the first number is 2. You need a 7. Look for it in a map of earlier numbers. If it’s missing, store the 2 and its index.',
        ],
      },
      {
        heading: 'Test the order of operations',
        paragraphs: [
          'Why check the map before adding the number? Try a target of 6 with just one 3. Storing the 3 first could let you use the same index twice.',
          'Now try [3, 3]. The second 3 finds the first one in the map, so you can return two different indices. Write that example down as a test.',
        ],
      },
      {
        heading: 'Try again with different numbers',
        paragraphs: [
          'Tomorrow, open a blank editor and try [4, 1, 8] with a target of 9. Say what the map holds just before you reach 8.',
          'If you get stuck, look up only the step you missed. Close your notes and finish the solution. Use that step as the prompt for your next review.',
        ],
      },
    ],
    related: [
      { key: 'spaced-repetition', label: 'Spaced repetition for coding interviews' },
      { key: 'anki-vs-memory-room', label: 'Anki vs. Memory Rooms for coding interviews' },
    ],
    ctaLabel: PRIMARY_CTA,
  },
  {
    key: 'spaced-repetition',
    seoKey: 'spaced-repetition',
    eyebrow: 'Planning your review',
    h1: 'Spaced repetition for coding interviews',
    lede: 'Try solving a familiar problem after a break. How much you can do without help tells you when to review it again.',
    sections: [
      {
        heading: 'Pick a starting schedule',
        paragraphs: [
          'Pick a problem you solved today. Before you close it, write down a question about the decision that took the most thought.',
          'Try answering tomorrow, three days later and again the following week. Treat those dates as a starting point and adjust them as you go.',
        ],
      },
      {
        heading: 'Decide when to come back',
        paragraphs: [
          'If you needed a hint, write a smaller example that exposes the step you missed. Try it again tomorrow before looking at your notes.',
          'If you solved it and could explain why it works, leave a longer gap. Next time, change the input or a constraint to see whether the same approach still works.',
        ],
      },
      {
        heading: 'Make time for a second attempt',
        paragraphs: [
          'With an interview a few days away, pick a short list of problems you can revisit. Leave room on your calendar for a second attempt at the hardest ones.',
          'On a busy day, trace one example aloud and predict the next line of code. Save a full attempt in a blank editor for your next longer session.',
        ],
      },
    ],
    related: [
      { key: 'why-you-forget', label: 'Why you forget problems you already solved' },
      { key: 'anki-vs-memory-room', label: 'Anki vs. Memory Rooms for coding interviews' },
    ],
    ctaLabel: PRIMARY_CTA,
  },
  {
    key: 'anki-vs-memory-room',
    seoKey: 'anki-vs-memory-room',
    eyebrow: 'Study tools',
    h1: 'Anki vs. Memory Rooms for coding interviews',
    lede: 'A flashcard can ask you to recall a rule. A Memory Room gives you a scene to connect the steps. Here’s how to use both to practice Two Sum.',
    sections: [
      {
        heading: 'Write a question you can check',
        paragraphs: [
          'On the front of an Anki card, ask what should happen first in Two Sum. Should you store the current number or look for its partner?',
          'On the back, put the reason. Looking up the partner first keeps you from using the same index twice. Add [3, 3] with a target of 6 as a quick test.',
        ],
      },
      {
        heading: 'Connect the rule to a scene',
        paragraphs: [
          'In the Two Sum room, picture the brass key cabinet. Each hook represents a number you’ve already seen. Check the hook for the missing partner before hanging a new token.',
          'Close the room and trace [2, 7] with a target of 9. Explain what the hook stands for in your code and why the second number finds the first.',
        ],
      },
      {
        heading: 'Check what you can do without either cue',
        paragraphs: [
          'When the card comes up again, write the solution before flipping it. Run through an example with a repeated number and check the indices you return.',
          'If you remember the scene but miss a step in code, make the next card about that step. If the code works, try explaining why a single pass is enough.',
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
