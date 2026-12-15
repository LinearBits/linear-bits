/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Item } from '@/content/types';
import type { ImageQuizCard, ProblemBlock } from './deckModel';

const recordAttempt = vi.hoisted(() => vi.fn());
const logMistake = vi.hoisted(() => vi.fn());

vi.mock('@/store/study', () => ({
  useProgressPort: () => ({ recordAttempt, logMistake }),
}));
vi.mock('@linearbits/code-puzzle/ReassemblePane', () => ({ ReassemblePane: () => null }));
vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: () => null,
}));
vi.mock('@/surfaces/learning/learn/scenes/sceneRecallLoader', () => ({
  loadSceneBookEntry: vi.fn(),
}));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PROBLEM_SCENES: 'problem_scenes',
  usePremiumFeature: () => ({ allowed: true, resolved: true }),
}));

import { ImageQuizCardView } from './ImageQuizCardView';

const item = {
  id: 'two-sum',
  pluginId: 'two-sum',
  kind: 'problem',
  title: 'Two Sum',
  tags: [],
  status: 'live',
  courseId: 'arrays',
  topicId: 'arrays-basics',
} as unknown as Item;

const block = { item, tags: [], cards: [], quizCount: 0, phase: 'learn' } as ProblemBlock;
const imageCard = {
  kind: 'image-quiz',
  key: 'ds:q0',
  imageUrl: '/scene.png',
  prompt: 'Which structure is this?',
  choices: [
    { label: 'Stack', correct: true },
    { label: 'Queue', correct: false },
  ],
  explain: 'LIFO — the last plate goes on top.',
  qIndex: 1,
  qCount: 1,
} as ImageQuizCard;

const handlers = {
  onAnswered: vi.fn(),
  onAdvance: vi.fn(),
  onRestartQuiz: vi.fn(),
  onPrev: vi.fn(),
  onNext: vi.fn(),
  canPrev: true,
  canNext: true,
  onGoToQuestion: vi.fn(),
  quizRunSeed: 1,
  quizAttempt: 0,
};

beforeEach(() => {
  recordAttempt.mockClear();
  logMistake.mockClear();
  handlers.onAnswered.mockClear();
});

afterEach(() => cleanup());

describe('mobile image quiz card', () => {
  it('records the data-structure image quiz answer', () => {
    render(<ImageQuizCardView card={imageCard} block={block} {...handlers} />);

    expect(screen.getByAltText('Memory scene 1 of 1')).toBeTruthy();
    fireEvent.click(screen.getByText('Stack'));
    expect(recordAttempt).toHaveBeenCalledWith('two-sum', true);
    expect(handlers.onAnswered).toHaveBeenCalledWith(true);
  });
});
