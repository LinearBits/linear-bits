import type { PegGlyphId } from './pegGlyphs';
import { STORY_PICTURE_SEEDS, STORY_WORLDS } from './storyWorlds';

export type PegKind = 'number' | 'letter';
export type PegSystem = 'shape' | 'rhyme' | 'count' | 'initial' | 'personal';

export interface PegOption {
  /** Stable slug; this is the value written to storage when it is picked. */
  id: string;
  /** What the picture is, in one or two words. */
  name: string;
  system: PegSystem;
  /** One line: why this picture belongs to this peg. */
  why: string;
  glyph: PegGlyphId;
  tint: PegTint;
  emoji?: string;
}

export interface Peg {
  /** `n0`…`n9`, `a`…`z`. */
  id: string;
  kind: PegKind;
  /** What is printed big on the card: `0`…`9`, `A`…`Z`. */
  symbol: string;
  /** Spoken name, for screen readers and the inspector's sub-label. */
  label: string;
  options: readonly PegOption[];
}

/** Plate palettes. */
export type PegTint = 'amber' | 'coral' | 'mint' | 'sky' | 'plum' | 'moss' | 'sand' | 'ice';

const TINTS: readonly PegTint[] = ['amber', 'sky', 'coral', 'moss', 'plum', 'sand', 'mint', 'ice'];

export type OptionSeed = [name: string, system: PegSystem, glyph: PegGlyphId, why: string];

function storyOptions(pegId: string): PegOption[] {
  const tints: readonly PegTint[] = ['plum', 'ice', 'sky'];
  return STORY_WORLDS.flatMap((world, index) => {
    const seed = STORY_PICTURE_SEEDS[world.id][Number(pegId.slice(1))];
    const id = world.choices[pegId];
    return seed && id ? [{ ...seed, id, tint: tints[index]! }] : [];
  });
}

/**
 * Tints are assigned, not authored: eight options drawn from an eight-colour
 * wheel are distinct by construction, and the per-peg offset keeps neighbouring
 * cards from landing on the same colour run.
 */
export function peg(
  id: string,
  kind: PegKind,
  symbol: string,
  label: string,
  offset: number,
  seeds: OptionSeed[],
): Peg {
  return {
    id,
    kind,
    symbol,
    label,
    options: [
      ...seeds.map(([name, system, glyph, why], index) => ({
        id: `${id}-${glyph}`,
        name,
        system,
        why,
        glyph,
        tint: TINTS[(index + offset) % TINTS.length]!,
      })),
      ...(kind === 'number' ? storyOptions(id) : []),
    ],
  };
}
