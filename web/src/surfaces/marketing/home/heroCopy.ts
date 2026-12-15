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
    eyebrow: 'LinearBits Learn · Tech Prep',
    headlinePrefix: 'Practice for coding interviews',
    headlineEmphasis: 'one pattern at a time.',
    subcopy:
      'Each Memory Room turns a coding pattern into a scene. Follow the algorithm step by step, then write the solution from memory.',
  },
  'category-first': {
    eyebrow: 'LinearBits Learn · Memory Rooms',
    headlinePrefix: 'See the pattern.',
    headlineEmphasis: 'Code it from memory.',
    subcopy:
      'Prepare for coding interviews with visual examples. Explore a Memory Room, trace the solution and test what you remember a few days later.',
  },
};
