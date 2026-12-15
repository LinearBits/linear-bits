/**
 * Hero headline and framing for the landing page. Both copy arms center on
 * the Memory Language and long-term interview recall — learning patterns so
 * they hold months later instead of fading after practice.
 */
export type HeroVariant = 'problem-first' | 'category-first';

export type StartPlacement = 'hero' | 'tracks' | 'demo' | 'pricing' | 'final';

export interface HeroCopy {
  eyebrow: string;
  headlinePrefix: string;
  headlineEmphasis: string;
  subcopy: string;
}

export const HERO_COPY: Readonly<Record<HeroVariant, HeroCopy>> = {
  'problem-first': {
    eyebrow: 'Visual Memory Language · Interview Prep',
    headlinePrefix: 'Remember every pattern,',
    headlineEmphasis: 'never blank in an interview',
    subcopy:
      'Turn abstract algorithms into spatial memory rooms, step-by-step state animations, and retrieval drills — built to stay fresh months after you solve them.',
  },
  'category-first': {
    eyebrow: 'The Memory Language for Technical Interviews',
    headlinePrefix: 'See the move in a room.',
    headlineEmphasis: 'Write the code from recall.',
    subcopy:
      'Pair spatial memory rooms with interactive animations and spaced retrieval so every problem clicks on sight and holds under real interview pressure.',
  },
};
