import cards from '@linearbits/course-algorithms/memory-cards/streams';
import type { ProblemMemoryCard } from './types';

export const CARDS_STREAMS = cards as unknown as Readonly<Record<string, ProblemMemoryCard>>;
