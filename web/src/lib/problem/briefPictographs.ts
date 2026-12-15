/**
 * Concrete mnemonic nouns that read better as big animated icons than as bare words.
 * Matching is case-insensitive on whole word tokens only.
 */

type BriefPictographId = 'tortoise' | 'hare' | 'rabbit' | 'dog' | 'crane' | 'door' | 'doors';

export type BriefPictograph = {
  id: BriefPictographId;
  /** Spoken / accessible name for the icon. */
  label: string;
  /** Color emoji used as the visible icon. */
  emoji: string;
  /** Twemoji 72px asset code (no extension). */
  twemoji: string;
};

/** Longer keys first so "doors" wins over "door". */
const PICTOGRAPH_BY_WORD: Readonly<Record<string, BriefPictograph>> = {
  tortoise: { id: 'tortoise', label: 'tortoise', emoji: '🐢', twemoji: '1f422' },
  hare: { id: 'hare', label: 'hare', emoji: '🐇', twemoji: '1f407' },
  rabbit: { id: 'rabbit', label: 'rabbit', emoji: '🐰', twemoji: '1f430' },
  dog: { id: 'dog', label: 'dog', emoji: '🐕', twemoji: '1f415' },
  crane: { id: 'crane', label: 'crane', emoji: '🏗️', twemoji: '1f3d7' },
  doors: { id: 'doors', label: 'doors', emoji: '🚪', twemoji: '1f6aa' },
  door: { id: 'door', label: 'door', emoji: '🚪', twemoji: '1f6aa' },
};

export type BriefPictographSegment =
  | { kind: 'text'; text: string }
  | { kind: 'pictograph'; text: string; pictograph: BriefPictograph };

export type BriefPictographSize = 'sm' | 'md' | 'lg';

const WORD_SPLIT_RE = /(\b[A-Za-z][A-Za-z']*\b)/g;

export function pictographForWord(word: string): BriefPictograph | undefined {
  if (!word || typeof word !== 'string') return undefined;
  return PICTOGRAPH_BY_WORD[word.toLowerCase()];
}

/** Split prose into plain text and pictograph-ready whole words. */
export function splitBriefPictographs(text: string): BriefPictographSegment[] {
  if (!text || typeof text !== 'string') return [];
  const segments: BriefPictographSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(WORD_SPLIT_RE)) {
    const index = match.index ?? 0;
    const word = match[0] ?? '';
    if (index > last) {
      segments.push({ kind: 'text', text: text.slice(last, index) });
    }
    const pictograph = pictographForWord(word);
    if (pictograph) {
      segments.push({ kind: 'pictograph', text: word, pictograph });
    } else {
      segments.push({ kind: 'text', text: word });
    }
    last = index + word.length;
  }
  if (last < text.length) {
    segments.push({ kind: 'text', text: text.slice(last) });
  }
  return mergeAdjacentText(segments);
}

function mergeAdjacentText(segments: BriefPictographSegment[]): BriefPictographSegment[] {
  const merged: BriefPictographSegment[] = [];
  for (const segment of segments) {
    const prev = merged[merged.length - 1];
    if (segment.kind === 'text' && prev?.kind === 'text') {
      merged[merged.length - 1] = { kind: 'text', text: prev.text + segment.text };
    } else {
      merged.push(segment);
    }
  }
  return merged;
}

export function twemojiUrl(code: string): string {
  return `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${code}.png`;
}
