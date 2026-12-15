import { useCallback } from 'react';
import {
  clearPersonalProblemMemoryCard,
  readProblemMemoryCard,
  useProblemMemoryCard,
  writePersonalProblemMemoryCard,
  type PersonalProblemMemoryCard,
} from '@/store/persistence/problemMemoryCards';

export interface StudioPersonalMemoryCard {
  title: string;
  body: string;
  updatedAt: number;
}

const EMPTY_PERSONAL_CARD: StudioPersonalMemoryCard = {
  title: '',
  body: '',
  updatedAt: 0,
};

function studioCard(value: PersonalProblemMemoryCard | undefined): StudioPersonalMemoryCard {
  return value ?? EMPTY_PERSONAL_CARD;
}

export function readStudioPersonalMemoryCard(itemId: string): StudioPersonalMemoryCard {
  return studioCard(readProblemMemoryCard(itemId)?.personal);
}

export function writeStudioPersonalMemoryCard(
  itemId: string,
  value: { title: unknown; body: unknown },
  updatedAt = Date.now(),
): StudioPersonalMemoryCard {
  const body = typeof value.body === 'string' ? value.body.trim() : '';
  if (!body) {
    clearPersonalProblemMemoryCard(itemId);
    return EMPTY_PERSONAL_CARD;
  }
  return studioCard(writePersonalProblemMemoryCard(itemId, value, updatedAt));
}

function clearStudioMemoryCue(itemId: string): void {
  clearPersonalProblemMemoryCard(itemId);
}

function useStudioPersonalMemoryCard(
  itemId: string,
): [StudioPersonalMemoryCard, (value: { title: string; body: string }) => void] {
  const value = studioCard(useProblemMemoryCard(itemId)?.personal);
  const setValue = useCallback(
    (next: { title: string; body: string }) => {
      writeStudioPersonalMemoryCard(itemId, next);
    },
    [itemId],
  );
  return [value, setValue];
}

export function readStudioMemoryCue(itemId: string): string {
  return readStudioPersonalMemoryCard(itemId).body;
}

export function writeStudioMemoryCue(itemId: string, value: unknown): string {
  const body = typeof value === 'string' ? value.trim() : '';
  if (!body) {
    clearStudioMemoryCue(itemId);
    return '';
  }
  const current = readStudioPersonalMemoryCard(itemId);
  return writeStudioPersonalMemoryCard(itemId, {
    title: current.title,
    body,
  }).body;
}

export function useStudioMemoryCue(itemId: string): [string, (value: string) => void] {
  const [card, setCard] = useStudioPersonalMemoryCard(itemId);
  const setValue = useCallback(
    (body: string) => {
      setCard({ title: card.title, body });
    },
    [card.title, setCard],
  );
  return [card.body, setValue];
}
