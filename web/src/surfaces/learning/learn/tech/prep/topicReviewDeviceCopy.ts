import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import {
  mergeTopicCards,
  parseTopicCard,
  type TopicReviewCard,
  type TopicReviewCards,
} from './topicReviewCards';

const NO_CARDS: TopicReviewCards = {};

export function topicReviewCopyKey(viewerKey: string): string {
  return `linear-pad:topic-reviews:v1:${viewerKey}`;
}

export function readTopicReviewCopy(viewerKey: string): TopicReviewCards {
  try {
    const raw = safeLocalStorage()?.getItem(topicReviewCopyKey(viewerKey));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return NO_CARDS;
    const cards: Record<string, TopicReviewCard> = {};
    for (const row of parsed) {
      const card = parseTopicCard(row);
      if (card) cards[card.questionId] = card;
    }
    return cards;
  } catch {
    return NO_CARDS;
  }
}

/** Writes the copy, or removes its key once nothing is left. False when storage refused. */
export function writeTopicReviewCopy(viewerKey: string, cards: TopicReviewCards): boolean {
  try {
    const storage = safeLocalStorage();
    if (!storage) return false;
    const rows = Object.values(cards);
    if (rows.length === 0) storage.removeItem(topicReviewCopyKey(viewerKey));
    else storage.setItem(topicReviewCopyKey(viewerKey), JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

/**
 * Hands a guest's schedule to the account that signed in over it. The guest
 * copy goes only once the account's copy is written. True when anything moved.
 */
export function claimGuestTopicReviews(viewerKey: string): boolean {
  if (viewerKey === 'guest') return false;
  const guest = readTopicReviewCopy('guest');
  if (Object.keys(guest).length === 0) return false;
  if (!writeTopicReviewCopy(viewerKey, mergeTopicCards(readTopicReviewCopy(viewerKey), guest))) {
    return false;
  }
  return writeTopicReviewCopy('guest', NO_CARDS);
}
