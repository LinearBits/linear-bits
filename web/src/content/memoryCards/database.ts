import cards from '@linearbits/course-data-structures/memory-cards/database';
import type { ProblemMemoryCard } from './types';

export const CARDS_DATABASE = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
