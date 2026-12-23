/**
 * Code Echoes library — pure, framework-free. Shared by the build-time extractor
 * and the runtime panel. See {@link ./types} for the vocabulary.
 */
export type {
  ConceptDef,
  EchoBlock,
  EchoGroup,
  EchoIndex,
  EchoMember,
  SectionKindLabelMap,
} from './types';
export { extractBlocks } from './extract';
export { buildEchoIndex } from './cluster';

import { matchConcepts } from './concepts';
import { shapeHash } from './fingerprint';
import type { EchoGroup, EchoIndex } from './types';

/** The group keys a block belongs to: one per named concept, plus its shape. */
function blockKeys(text: string, lang?: string): string[] {
  const keys = matchConcepts(text).map((c) => `concept:${c}`);
  keys.push(`shape:${shapeHash(text, lang)}`);
  return keys;
}

/**
 * Every echo group a block joins, concept groups first. Pure — the runtime panel
 * feeds it a clicked section's text and the generated index.
 */
export function lookupGroups(index: EchoIndex, text: string, lang?: string): EchoGroup[] {
  const out: EchoGroup[] = [];
  const seen = new Set<number>();
  for (const key of blockKeys(text, lang)) {
    const gi = index.byKey[key];
    if (gi === undefined || seen.has(gi)) continue;
    seen.add(gi);
    const g = index.groups[gi];
    if (g) out.push(g);
  }
  return out;
}
