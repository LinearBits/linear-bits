import { patternsForTags } from '@/content/patterns';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import { authoredHintsFor } from './authoredHints';

export interface HintLadderSource {
  id: string;
  summary?: string | undefined;
  tags: readonly string[];
}

export interface HintLadder {
  hints: string[];
  /** How many leading entries are authored for this exact problem (#40). */
  authoredCount: number;
}

/**
 * Authored per-problem hints first, then the tag-derived pattern-card ladder as the
 * tail. The derived tail is never dropped: a problem with no authored entry keeps
 * exactly the ladder it had before, and an authored one still ends on the general
 * pattern so the learner leaves with the transferable idea, not just this answer.
 */
export function buildHintLadder(item: HintLadderSource): HintLadder {
  const authored = authoredHintsFor(item.id);
  const cards = patternsForTags(item.tags);
  const derived = [item.summary, ...cards.flatMap((c) => [c.idea, c.whenToUse, c.complexity])];
  const hints: string[] = [];
  const seen = new Set<string>();
  let authoredCount = 0;
  for (const [index, hint] of [...authored, ...derived].entries()) {
    const text = hint?.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    hints.push(text);
    // Counted as they land, not from authored.length: a blank or duplicated entry
    // is dropped, and a miscount would label a derived hint "for this problem".
    if (index < authored.length) authoredCount += 1;
  }
  return { hints, authoredCount };
}

/**
 * How far the learner got in each problem's ladder. Revealing a hint is a decision
 * they should not have to repeat, so re-opening the panel — or coming back from
 * another problem — resumes where they stopped rather than re-hiding the answer.
 * It belongs to the account: a signed-in learner leaving takes their reveals along.
 */
const revealedByItem = accountScopedMap<string, number>();

export function revealedHintCount(itemId: string): number {
  return revealedByItem.get(itemId) ?? 1;
}

export function rememberRevealedHints(itemId: string, count: number): void {
  revealedByItem.set(itemId, Math.max(revealedHintCount(itemId), count));
}

export function resetRevealedHintsForTests(): void {
  revealedByItem.clear();
}
