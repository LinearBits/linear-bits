import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentType } from 'react';
import { makeQuizPanel } from './practice';
import type { QuizQuestion } from '../core/types';

const quiz: QuizQuestion[] = [
  {
    id: 'q1',
    prompt: 'First?',
    choices: [{ label: 'A', correct: true }, { label: 'B' }, { label: 'C' }],
    explain: 'because',
  },
  {
    id: 'q2',
    prompt: 'Second?',
    choices: [{ label: 'D', correct: true }, { label: 'E' }],
    explain: 'because',
  },
];

function render(Panel: ComponentType) {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<Panel />);
  return {
    prompt: host.querySelector('p')?.textContent ?? '',
    promptCode: host.querySelector('pre')?.textContent ?? '',
    choices: [...host.querySelectorAll('li button')].map((b) => b.textContent ?? ''),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('makeQuizPanel', () => {
  it('keeps author order by default', () => {
    const view = render(makeQuizPanel(quiz));
    expect(view.prompt).toBe('First?');
    expect(view.choices).toEqual(['A', 'B', 'C']);
  });

  it('shows the worked input under the question', () => {
    const view = render(makeQuizPanel([{ ...quiz[0]!, promptCode: '[2,7,11,15], target=9' }]));
    expect(view.promptCode).toBe('[2,7,11,15], target=9');
  });

  it('shuffles questions and choices when configured', () => {
    // Fisher–Yates with random()=0 swaps every slot with the head: a stable,
    // non-identity permutation.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const view = render(makeQuizPanel(quiz, { shuffle: true }));
    expect(view.prompt).toBe('Second?');
    expect(view.choices).toEqual(['E', 'D']);
  });

  it('shuffling preserves the full choice set', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = render(makeQuizPanel([quiz[0]!], { shuffle: true }));
    expect([...view.choices].sort()).toEqual(['A', 'B', 'C']);
  });
});
