import { describe, expect, it } from 'vitest';
import { buildNativeQuestionCard } from './questionCard';

describe('buildNativeQuestionCard', () => {
  it('builds a native question card with vector stroke border, system element, and note preset', () => {
    const card = buildNativeQuestionCard(
      'Explain time complexity of your approach.',
      { x: 100, y: 200 },
      'technical',
    );
    expect(card.strokes.length).toBeGreaterThan(0);
    expect(card.sysElements).toHaveLength(1);
    const elem = card.sysElements[0]!;
    expect(elem.type).toBe('client');
    expect(elem.x).toBe(100);
    expect(elem.y).toBe(200);
    expect(elem.width).toBeGreaterThanOrEqual(160);
    expect(elem.height).toBe(65);
    expect(elem.label).toContain('[technical]');
    expect(elem.label).toContain('Explain time complexity');

    expect(card.notePreset.kind).toBe('question');
    expect(card.notePreset.color).toBe('sky');
    expect(card.notePreset.body).toBe('Explain time complexity of your approach.');
  });

  it('produces unique element ids on each call', () => {
    const a = buildNativeQuestionCard('q', { x: 0, y: 0 });
    const b = buildNativeQuestionCard('q', { x: 0, y: 0 });
    expect(a.sysElements[0]!.id).not.toBe(b.sysElements[0]!.id);
  });
});
