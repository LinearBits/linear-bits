export type LivePatternCard = {
  id: string;
  title: string;
  idea: string;
  whenToUse: string;
  complexity: string;
  realWorld: string;
  interviewTip: string;
  pitfall?: string;
  tradeoff?: string;
};

let liveById: ReadonlyMap<string, LivePatternCard> | null = null;

function normalize(tag: string): string {
  return tag.trim().toLowerCase();
}

/** Swap in authoritative API cards; null restores the authored offline catalog. */
export function setLivePatterns(cards: ReadonlyArray<LivePatternCard> | null | undefined): void {
  if (cards == null) {
    liveById = null;
    return;
  }
  const map = new Map<string, LivePatternCard>();
  for (const card of cards) {
    if (!card?.id || !card.title || !card.idea) continue;
    map.set(normalize(card.id), {
      id: card.id,
      title: card.title,
      idea: card.idea,
      whenToUse: card.whenToUse ?? '',
      complexity: card.complexity ?? '',
      realWorld: card.realWorld ?? '',
      interviewTip: card.interviewTip ?? '',
      ...(card.pitfall ? { pitfall: card.pitfall } : {}),
      ...(card.tradeoff ? { tradeoff: card.tradeoff } : {}),
    });
  }
  liveById = map;
}

export function getLivePatternsById(): ReadonlyMap<string, LivePatternCard> | null {
  return liveById;
}
