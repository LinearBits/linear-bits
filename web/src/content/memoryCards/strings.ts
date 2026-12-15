import cards from '@linearbits/course-data-structures/memory-cards/strings';
import type { ProblemMemoryCard } from './types';

export const CARDS_STRINGS = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
