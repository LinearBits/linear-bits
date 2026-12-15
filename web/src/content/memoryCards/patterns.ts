import cards from '@linearbits/course-algorithms/memory-cards/patterns';
import type { ProblemMemoryCard } from './types';

export const CARDS_PATTERNS = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
