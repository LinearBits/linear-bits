/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseNotesEnvelope, writeNotesEnvelope } from './notesEnvelope';

describe('notesEnvelope', () => {
  it('keeps plain notes in the text engine', () => {
    expect(parseNotesEnvelope('edge case')).toEqual({ engine: 'text', body: 'edge case' });
    expect(writeNotesEnvelope('text', 'edge case')).toBe('edge case');
  });

  it('round-trips draft and block bodies', () => {
    const draft = writeNotesEnvelope('draft', '{"blocks":[]}');
    const block = writeNotesEnvelope('block', '[{"type":"paragraph"}]');
    expect(parseNotesEnvelope(draft)).toEqual({ engine: 'draft', body: '{"blocks":[]}' });
    expect(parseNotesEnvelope(block)).toEqual({
      engine: 'block',
      body: '[{"type":"paragraph"}]',
    });
  });

  it('treats an unknown prefix as text', () => {
    const text = '\u0000lb-notes:mystery\nhello';
    expect(parseNotesEnvelope(text)).toEqual({ engine: 'text', body: text });
  });
});
