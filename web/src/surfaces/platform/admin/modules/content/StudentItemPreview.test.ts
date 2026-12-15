/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { itemPreviewLines } from './StudentItemPreview';

describe('itemPreviewLines', () => {
  it('builds a readable lesson preview without exposing code blocks', () => {
    expect(
      itemPreviewLines('reading', {
        blocks: [
          { kind: 'heading', level: 2, text: 'Invariant' },
          { kind: 'prose', text: 'Keep the window valid.' },
          { kind: 'code', lang: 'ts', code: 'private source' },
          { kind: 'problemRef', itemId: 'two-sum' },
        ],
      }),
    ).toEqual(['Invariant', 'Keep the window valid.', 'Practice: two-sum']);
  });

  it('never echoes a problem item raw lesson body', () => {
    const body = JSON.stringify({ blocks: [{ kind: 'prose', text: 'internal' }] });
    expect(itemPreviewLines('problem', body)).toEqual([]);
    expect(itemPreviewLines('problem', JSON.stringify({ summary: 'The ask' }))).toEqual([
      'The ask',
    ]);
  });

  it('shows only checkpoint prompts', () => {
    expect(
      itemPreviewLines('quiz', {
        questions: [
          {
            prompt: 'When should the left pointer move?',
            choices: [{ label: 'After invalidation', isCorrect: true }],
            explain: 'Private author explanation',
          },
        ],
      }),
    ).toEqual(['Q1. When should the left pointer move?']);
  });
});
