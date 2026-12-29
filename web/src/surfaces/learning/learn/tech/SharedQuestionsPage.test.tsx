/** @vitest-environment happy-dom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  openQuestionSet,
  submitQuestionSet,
  type QuestionSet,
} from '@/platform/api/learnQuestionSets';
import SharedQuestionsPage from './SharedQuestionsPage';

vi.mock('@/platform/api/learnQuestionSets', () => ({
  openQuestionSet: vi.fn(),
  submitQuestionSet: vi.fn(),
}));

const set: QuestionSet = {
  id: 'set',
  title: 'Arrays',
  mode: 'take-home',
  interviewerName: 'Jamie',
  questions: [
    { skillId: 'big-o', questionId: 'a', prompt: 'Why is append fast?' },
    { skillId: 'big-o', questionId: 'b', prompt: 'When does it slow down?' },
  ],
  expiresAt: '2030-01-01T00:00:00Z',
};

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const write = (value: string) =>
  fireEvent.change(screen.getByRole('textbox'), { target: { value } });

beforeEach(() => {
  history.replaceState(null, '', '/learn/questions#test-set');
  vi.mocked(openQuestionSet).mockResolvedValue(set);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('opens practice links with prompts alone', async () => {
  vi.mocked(openQuestionSet).mockResolvedValue({ ...set, mode: 'practice' });
  render(<SharedQuestionsPage />);
  await screen.findByRole('heading', { name: '1. ' + set.questions[0]!.prompt });
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.getAllByRole('textbox')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: /Submit/ })).toBeNull();
  expect(screen.queryByText(/Jamie/)).toBeNull();
});

it('keeps the ordered draft through failed submission and requires explicit review', async () => {
  vi.mocked(submitQuestionSet)
    .mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockResolvedValue({ submittedAt: '2026-12-30T00:00:00Z' });
  render(<SharedQuestionsPage />);
  await screen.findByText('Interview with Jamie');
  press('Start');
  write('Amortized cost');
  press('Next question');
  press('Review answers');
  expect(
    screen.getByRole('button', { name: 'Submit answers to Jamie' }).hasAttribute('disabled'),
  ).toBe(true);
  press('Edit answer 2');
  write('When the array resizes');
  press('Review answers');
  expect(submitQuestionSet).not.toHaveBeenCalled();
  press('Submit answers to Jamie');
  await screen.findByText('Connection interrupted');
  expect(screen.getByText('Amortized cost')).toBeTruthy();
  press('Submit answers to Jamie');
  await screen.findByText('Answers submitted');
  expect(submitQuestionSet).toHaveBeenLastCalledWith('test-set', [
    { questionId: 'a', text: 'Amortized cost' },
    { questionId: 'b', text: 'When the array resizes' },
  ]);
});

it('does not show any prompts for an unverified recipient', async () => {
  vi.mocked(openQuestionSet).mockRejectedValue(new Error('Verify the invited email.'));
  render(<SharedQuestionsPage />);
  await screen.findByText('Verify the invited email.');
  expect(screen.queryByText(set.questions[0]!.prompt)).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
});
