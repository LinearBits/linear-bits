/**
 * Browser-safe Code Echoes access.
 *
 * The generated index contains paid solution-derived snippets, so it is not
 * loaded into the public client bundle. The API-backed surface can replace
 * this empty index after entitlement-aware delivery is available.
 */
import { lookupGroups, type EchoGroup, type EchoIndex } from '@/lib/echoes';

const EMPTY_ECHO_INDEX: EchoIndex = Object.freeze({
  groups: [],
  byKey: {},
  concepts: [],
  stats: Object.freeze({ problems: 0, blocks: 0, groups: 0, concepts: 0 }),
});

/** The index if already loaded, else null (no load triggered). */
export function loadedEchoIndex(): EchoIndex | null {
  return EMPTY_ECHO_INDEX;
}

/** Load (and cache) the generated index. Safe to call repeatedly. */
export async function loadEchoIndex(): Promise<EchoIndex> {
  return EMPTY_ECHO_INDEX;
}

/** Every echo group a block of source text belongs to (concept groups first). */
export function echoesForText(index: EchoIndex, text: string): EchoGroup[] {
  return lookupGroups(index, text);
}

/**
 * Reach is unavailable while solution-derived echo data is withheld from the
 * browser bundle.
 */
export function echoReachForText(text: string): number {
  void text;
  return 0;
}
