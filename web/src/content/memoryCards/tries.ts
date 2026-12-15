import cards from '@linearbits/course-data-structures/memory-cards/tries';
import type { ProblemMemoryCard } from './types';

export const CARDS_TRIES = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
