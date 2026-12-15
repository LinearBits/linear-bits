import cards from '@linearbits/course-design/memory-cards/design';
import type { ProblemMemoryCard } from './types';

export const CARDS_DESIGN = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
