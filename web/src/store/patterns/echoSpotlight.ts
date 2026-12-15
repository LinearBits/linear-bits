/**
 * Echo spotlight — the block the learner is currently exploring, shared so a
 * standalone `block-sim` canvas node can mirror it. Ephemeral (in-memory): it
 * reflects live activity and resets each load. The Echoes panel sets it; the
 * board/canvas block-sim node reads it.
 */
import { createMemoryStore } from '@/store/createSyncStore';
import type { SectionKind } from '@linearbits/typealong/typeAlongSections';

export interface EchoSpotlight {
  simKey?: string | undefined;
  kind: SectionKind | 'statement';
  label: string;
}

const DEFAULT: EchoSpotlight = { simKey: 'swap', kind: 'statement', label: 'Swap two elements' };

const store = createMemoryStore<EchoSpotlight>(DEFAULT);

export function setEchoSpotlight(next: EchoSpotlight): void {
  const cur = store.get();
  if (cur.simKey === next.simKey && cur.kind === next.kind && cur.label === next.label) return;
  store.set(next);
}

export function useEchoSpotlight(): EchoSpotlight {
  return store.use();
}
