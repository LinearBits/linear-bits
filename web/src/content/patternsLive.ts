import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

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

interface LivePatternsState {
  byId: ReadonlyMap<string, LivePatternCard> | null;
}

const LIVE_PATTERNS_TOKEN = createRuntimeToken<LivePatternsState>('content/patternsLive');

function patternsStateFor(runtime: AppRuntime): LivePatternsState {
  return runtime.get(LIVE_PATTERNS_TOKEN, () => ({ byId: null }));
}

function normalize(tag: string): string {
  return tag.trim().toLowerCase();
}

/** Swap in authoritative API cards on `runtime`; null restores the authored offline catalog. */
export function setLivePatterns(
  cards: ReadonlyArray<LivePatternCard> | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = patternsStateFor(runtime);
  if (cards == null) {
    state.byId = null;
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
  state.byId = map;
}

export function getLivePatternsById(
  runtime: AppRuntime = currentAppRuntime(),
): ReadonlyMap<string, LivePatternCard> | null {
  return patternsStateFor(runtime).byId;
}
