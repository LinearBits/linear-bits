import { describe, expect, it } from 'vitest';
import { checkpointContent, choiceOrder } from './course-review-content.mjs';

const question = (id) => ({
  id,
  prompt: `Question ${id}?`,
  choices: [
    { label: 'Right' },
    { label: 'Wrong one' },
    { label: 'Wrong two' },
    { label: 'Wrong three' },
  ],
  answerIndex: 0,
  explain: 'Because.',
});

describe('review quiz choice order', () => {
  it('is a stable permutation of the choice positions', () => {
    const order = choiceOrder(4, 'demo-q1');
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
    expect(choiceOrder(4, 'demo-q1')).toEqual(order);
  });

  it('does not always show the authored first choice first', () => {
    const questions = Array.from({ length: 12 }, (_, index) => question(`demo-q${index}`));
    const html = checkpointContent({ questions, passPct: 100 });
    const firstLabels = [...html.matchAll(/<fieldset>[\s\S]*?<span>([^<]+)<\/span>/g)].map(
      (match) => match[1],
    );
    expect(firstLabels).toHaveLength(12);
    expect(firstLabels.some((label) => label !== 'Right')).toBe(true);
    expect(firstLabels.some((label) => label === 'Right')).toBe(true);
  });

  it('keeps each choice graded by its authored position', () => {
    const html = checkpointContent({ questions: [question('demo-q7')], passPct: 100 });
    const right = /value="(\d)" data-correct="true">\s*<span>([^<]+)</.exec(html);
    expect(right?.slice(1)).toEqual(['0', 'Right']);
    expect(html.match(/data-correct="true"/g)).toHaveLength(1);
  });
});
