/**
 * Contract test: everything this client puts on the wire must satisfy the Go
 * validator in backend/internal/domains/learning/learning/memory_cards_api.go.
 *
 * This is the test that was missing. The transport test mocks the network entirely and
 * the persistence tests only checked local shape, so a payload the server rejects looked
 * green on both sides — and every rejection is a non-retryable 400 that silently blocks
 * sync for ALL of a user's cards, not just the bad one.
 *
 * If you change `normalizeProblemMemoryCard` / `normalizeProblemMemoryScene` in Go,
 * change the rules encoded here too.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setSyncActive } from '@/store/persistence/sync';
import {
  hydrateProblemMemoryCards,
  resetProblemMemoryCardsForTesting,
  writePersonalProblemMemoryCard,
  writeSceneProblemMemoryCard,
  type ProblemMemoryCardsData,
} from './problemMemoryCards';
import { isRecord } from '@/lib/utils/isRecord';

/* ------------------------------------------------ the Go validator, transcribed */

const SHAPE_KINDS = new Set([
  'dog',
  'burger',
  'crane',
  'crate',
  'shelf',
  'arrow',
  'star',
  'heart',
  'bubble',
  'warning',
  'hero',
  'label',
]);
const COLORS = new Set(['mint', 'amber', 'rose', 'blue', 'violet', 'ink']);
const BACKGROUNDS = new Set(['grid', 'dots', 'night']);
const TEMPLATES = new Set([
  'blank',
  'rear-loader',
  'hungry-dog',
  'hero-signal',
  'treasure-route',
  'custom',
]);

const SCENE_KEYS = new Set(['version', 'title', 'note', 'background', 'templateId', 'shapes']);
const SHAPE_KEYS = new Set(['id', 'kind', 'x', 'y', 'scale', 'rotation', 'color', 'text']);

function runeLength(value: string): number {
  return Array.from(value).length;
}

/** Returns the reason the Go handler would reject this scene, or null if it accepts. */
function rejectScene(scene: unknown): string | null {
  if (!isRecord(scene)) return 'scene is not an object';
  // The decoder uses DisallowUnknownFields at every level: a stray key fails the
  // whole request with "invalid json", not just this card.
  for (const key of Object.keys(scene)) {
    if (key === 'updatedAt') continue; // stamped by the transport
    if (!SCENE_KEYS.has(key)) return `unknown scene field ${key}`;
  }
  if (scene.version !== 1) return 'scene version must be 1';
  if (typeof scene.title !== 'string' || runeLength(scene.title) > 72)
    return 'scene title too long';
  if (typeof scene.note !== 'string' || runeLength(scene.note) > 480) return 'scene note too long';
  if (typeof scene.background !== 'string' || !BACKGROUNDS.has(scene.background)) {
    return 'scene background is invalid';
  }
  if (typeof scene.templateId !== 'string' || !TEMPLATES.has(scene.templateId)) {
    return 'scene templateId is invalid';
  }
  if (!Array.isArray(scene.shapes) || scene.shapes.length < 1 || scene.shapes.length > 24) {
    return 'scene must contain 1 to 24 shapes';
  }
  const seen = new Set<string>();
  for (const shape of scene.shapes) {
    if (!isRecord(shape)) return 'shape is not an object';
    for (const key of Object.keys(shape)) {
      if (!SHAPE_KEYS.has(key)) return `unknown shape field ${key}`;
    }
    const id = shape.id;
    if (typeof id !== 'string' || runeLength(id) < 1 || runeLength(id) > 80) {
      return 'shape id must contain 1 to 80 characters';
    }
    if (seen.has(id)) return 'shape ids must be unique';
    seen.add(id);
    if (typeof shape.kind !== 'string' || !SHAPE_KINDS.has(shape.kind)) {
      return 'shape kind is invalid';
    }
    if (typeof shape.color !== 'string' || !COLORS.has(shape.color))
      return 'shape color is invalid';
    if (typeof shape.x !== 'number' || shape.x < 28 || shape.x > 612) return 'shape x out of range';
    if (typeof shape.y !== 'number' || shape.y < 28 || shape.y > 332) return 'shape y out of range';
    if (shape.kind !== 'label' && shape.text !== undefined) {
      return 'only label shapes may contain text';
    }
  }
  return null;
}

/** Returns the reason the Go handler would reject this card, or null if it accepts. */
function rejectCard(card: unknown): string | null {
  if (!isRecord(card)) return 'card is not an object';
  const problemId = card.problemId;
  if (typeof problemId !== 'string' || problemId.length < 1 || problemId.length > 200) {
    return 'problemId must contain 1 to 200 characters';
  }
  if (card.personal === undefined && card.scene === undefined) {
    return 'card must contain a personal or scene section';
  }
  if (card.personal !== undefined) {
    const personal = card.personal;
    if (!isRecord(personal)) return 'personal is not an object';
    const title = personal.title;
    const body = personal.body;
    if (typeof title !== 'string' || runeLength(title) < 1 || runeLength(title) > 72) {
      return 'personal title must contain 1 to 72 characters';
    }
    if (typeof body !== 'string' || runeLength(body) < 1 || runeLength(body) > 720) {
      return 'personal body must contain 1 to 720 characters';
    }
    if (typeof personal.updatedAt !== 'string') return 'personal updatedAt must be a timestamp';
    // Rejected beyond 5 minutes of clock skew.
    if (Date.parse(personal.updatedAt) > Date.now() + 5 * 60_000) {
      return 'personal updatedAt is too far in the future';
    }
  }
  if (card.scene !== undefined) {
    const sceneReason = rejectScene(card.scene);
    if (sceneReason) return sceneReason;
    const scene = card.scene as Record<string, unknown>;
    if (typeof scene.updatedAt !== 'string') return 'scene updatedAt must be a timestamp';
    if (Date.parse(scene.updatedAt) > Date.now() + 5 * 60_000) {
      return 'scene updatedAt is too far in the future';
    }
  }
  return null;
}

/* ------------------------------------------------------------------- the tests */

/** Mirrors the private dataToRows: this is exactly what push() sends. */
function wireRows(data: ProblemMemoryCardsData): unknown[] {
  return JSON.parse(
    JSON.stringify(
      Object.values(data.cards).map((card) => ({
        problemId: card.problemId,
        ...(card.personal
          ? {
              personal: {
                title: card.personal.title,
                body: card.personal.body,
                updatedAt: new Date(
                  Math.min(Math.max(1, card.personal.updatedAt), Date.now()),
                ).toISOString(),
              },
            }
          : {}),
        ...(card.scene
          ? {
              scene: {
                ...card.scene.payload,
                updatedAt: new Date(
                  Math.min(Math.max(1, card.scene.updatedAt), Date.now()),
                ).toISOString(),
              },
            }
          : {}),
      })),
    ),
  ) as unknown[];
}

const validShape = {
  id: 'crane-1',
  kind: 'crane',
  x: 200,
  y: 160,
  scale: 1,
  rotation: 0,
  color: 'mint',
};

describe('problem memory cards wire contract', () => {
  beforeEach(() => {
    setSyncActive(false);
    localStorage.clear();
    resetProblemMemoryCardsForTesting();
  });

  it('accepts a well-formed card (the validator is not vacuously permissive)', () => {
    expect(
      rejectCard({
        problemId: 'p1',
        personal: { title: 'Tail rule', body: 'Compare tails.', updatedAt: '2026-01-01T00:00:00Z' },
        scene: {
          version: 1,
          title: '',
          note: '',
          background: 'grid',
          templateId: 'custom',
          shapes: [validShape],
          updatedAt: '2026-01-01T00:00:00Z',
        },
      }),
    ).toBeNull();
    expect(rejectCard({ problemId: 'p1' })).toBe('card must contain a personal or scene section');
    const emptyShapeScene = {
      version: 1,
      title: '',
      note: '',
      background: 'grid',
      templateId: 'custom',
      shapes: [],
    };
    expect(rejectScene(emptyShapeScene)).toBe('scene must contain 1 to 24 shapes');
    expect(rejectScene({ ...emptyShapeScene, shapes: [validShape], stray: 1 })).toBe(
      'unknown scene field stray',
    );
    expect(
      rejectScene({ ...emptyShapeScene, background: 'chartreuse', shapes: [validShape] }),
    ).toBe('scene background is invalid');
  });

  it('never emits a card the server would reject, whatever the store is fed', () => {
    const hydrated = hydrateProblemMemoryCards({
      version: 1,
      cards: {
        // Legacy shape: unknown keys, no background/templateId, oversized text.
        legacy: {
          personal: { title: '', body: 'a cue with no title', updatedAt: 10 },
          scene: {
            payload: { nested: { cue: 'x' }, background: 'night', shapes: [validShape] },
            updatedAt: 20,
          },
        },
        // Over-long fields and an out-of-range shape.
        oversized: {
          personal: { title: 'T'.repeat(200), body: 'B'.repeat(2000), updatedAt: 30 },
          scene: {
            payload: {
              version: 1,
              background: 'not-a-background',
              templateId: 'not-a-template',
              shapes: [
                { ...validShape, id: 'dup', x: 99999, y: -5 },
                { ...validShape, id: 'dup' },
                { ...validShape, id: 'label-1', kind: 'label', text: 'a'.repeat(80) },
                { ...validShape, id: 'text-on-nonlabel', kind: 'dog', text: 'illegal' },
              ],
            },
            updatedAt: 40,
          },
        },
        // Emoji at the title boundary — Go counts runes, JS slices UTF-16 units.
        emoji: {
          personal: { title: `${'x'.repeat(71)}😀extra`, body: 'body', updatedAt: 50 },
        },
      },
    });

    const rows = wireRows(hydrated);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(rejectCard(row), `server would reject: ${JSON.stringify(row)}`).toBeNull();
    }
  });

  it('never emits a card the server would reject after real user writes', () => {
    writePersonalProblemMemoryCard('p1', { title: '', body: 'cue with no title' }, 1000);
    // A future timestamp from a skewed device clock must be clamped, not shipped.
    writePersonalProblemMemoryCard('p2', { title: 'Ok', body: 'ok' }, Date.now() + 60 * 60_000);
    writeSceneProblemMemoryCard(
      'p3',
      {
        version: 1,
        background: 'night',
        templateId: 'rear-loader',
        shapes: [validShape],
        stray: 'should be stripped',
      },
      2000,
    );

    const stored = hydrateProblemMemoryCards(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.PROBLEM_MEMORY_CARDS) ?? 'null'),
    );
    const rows = wireRows(stored);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(rejectCard(row), `server would reject: ${JSON.stringify(row)}`).toBeNull();
    }
  });

  it('drops an unpersistable scene rather than shipping a doomed batch', () => {
    // Zero shapes cannot satisfy the server, so the section must not be stored at all.
    expect(
      writeSceneProblemMemoryCard(
        'p4',
        { version: 1, background: 'grid', templateId: 'custom', shapes: [] },
        3000,
      ),
    ).toBeUndefined();
  });
});
