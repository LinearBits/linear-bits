/** Icebreaker prompts for the Pulse tool. Short, safe for a work room. */

export type IcebreakerCategory = 'warmup' | 'fun' | 'work' | 'reflect' | 'interview';

export interface Icebreaker {
  id: string;
  category: IcebreakerCategory;
  text: string;
}

export const ICEBREAKER_CATEGORIES: { id: IcebreakerCategory; label: string }[] = [
  { id: 'warmup', label: 'Warm-up' },
  { id: 'fun', label: 'Fun' },
  { id: 'work', label: 'Work' },
  { id: 'reflect', label: 'Reflect' },
  { id: 'interview', label: 'Interview' },
];

const raw: Record<IcebreakerCategory, string[]> = {
  warmup: [
    'In one word, how are you arriving today?',
    'What is one thing that went well this week?',
    'What is the weather like where you are, inside and out?',
    'What did you have for breakfast, and was it a good call?',
    'What is one small thing you are looking forward to?',
    'If today had a soundtrack, what would be playing?',
    'What is your energy level, 1 to 5, and why?',
    'Coffee, tea, water, or something else?',
  ],
  fun: [
    'What is the most useless skill you are proud of?',
    'Which fictional place would you move to tomorrow?',
    'What is your go-to karaoke song, even if you would never sing it?',
    'If you could instantly master one instrument, which one?',
    'What is a food combination people think is weird but you love?',
    'What was your first screen name or email address?',
    'Which board game are you unbeatable at?',
    'What is the best thing you have bought for under $20?',
    'Describe your week as a movie title.',
    'What animal best represents your working style?',
  ],
  work: [
    'What tool could you not do your job without?',
    'What is one thing that would make tomorrow 10% easier?',
    'What was the best piece of feedback you ever received?',
    'Which meeting could have been a message this week?',
    'What is one thing you learned recently that surprised you?',
    'What is a bug or incident you still think about?',
    'Which part of the codebase do you secretly love?',
    'What are you avoiding that you should just start?',
    'Who helped you this week, and how?',
    'What is your favourite keyboard shortcut?',
  ],
  reflect: [
    'What is something you changed your mind about this year?',
    'What would you tell yourself one year ago?',
    'What is one habit that quietly improved your life?',
    'When did you last feel in flow at work?',
    'What is a risk you are glad you took?',
    'What do you want more of, and less of, next month?',
    'What is a boundary you are proud of keeping?',
    'What is something you are still curious about?',
  ],
  interview: [
    'Tell us about a project you are proud of, in two minutes.',
    'What kind of problems make you lose track of time?',
    'What would your teammates say you are great at?',
    'What is a technology you recently learned, and why?',
    'How do you like to receive feedback?',
    'What does a great first week on a new team look like?',
    'What is a question you wish interviewers asked you?',
    'What drew you to this role?',
  ],
};

export const ICEBREAKERS: Icebreaker[] = (Object.keys(raw) as IcebreakerCategory[]).flatMap(
  (category) =>
    raw[category].map((text, index) => ({ id: `${category}-${index}`, category, text })),
);

export function icebreakerById(id: string | null): Icebreaker | null {
  if (!id) return null;
  return ICEBREAKERS.find((item) => item.id === id) ?? null;
}

/** A random prompt from `category` (or any), avoiding `excludeId` when possible. */
export function randomIcebreaker(
  category: IcebreakerCategory | 'all',
  excludeId: string | null,
  rand: () => number = Math.random,
): Icebreaker {
  const pool = ICEBREAKERS.filter((item) => category === 'all' || item.category === category);
  const candidates = pool.length > 1 ? pool.filter((item) => item.id !== excludeId) : pool;
  return candidates[Math.floor(rand() * candidates.length)] ?? ICEBREAKERS[0]!;
}
