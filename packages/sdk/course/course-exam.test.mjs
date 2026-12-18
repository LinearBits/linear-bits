// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { runCourseCli } from './course-cli.mjs';

const question = (id, topicId = 'sample') => ({
  id,
  topicId,
  topicTitle: topicId,
  prompt: `Question ${id}`,
  choices: [
    { label: 'Correct', correct: true },
    { label: 'Wrong', correct: false },
  ],
  explanation: 'Explanation',
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('draws CLI quiz questions without replacement from the requested topic', () => {
  const examBank = [question('a'), question('b'), question('c'), question('d', 'other')];
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  expect(runCourseCli({ examBank }, ['quiz', '--topic', 'sample', '--count', '2', '--json'])).toBe(
    0,
  );
  expect(JSON.parse(log.mock.calls[0][0]).map(({ id }) => id)).toEqual(['c', 'a']);
  expect(examBank.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
});

it.each(['constructor', 'toString', '__proto__'])('rejects inherited CLI command %s', (command) => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  expect(runCourseCli({}, [command])).toBe(1);
  expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Usage:'));
});

it('expires a throttled exam by elapsed time and prevents regrading revealed answers', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  window.__LINEAR_COURSE_DATA__ = { examBank: [question('a')] };
  document.body.innerHTML = `
    <div data-exam-app>
      <select data-exam-topic><option value="all" selected>All</option></select>
      <select data-exam-count><option value="1" selected>One</option></select>
      <select data-exam-timer><option value="1" selected>Minute</option></select>
      <button data-exam-start>Start</button>
      <div data-exam-actions><button data-exam-submit>Grade</button></div>
      <button data-exam-retry-missed>Retry missed</button>
      <div data-exam-questions></div><div data-exam-summary></div><output data-exam-clock></output>
    </div>`;
  await import('./course-review-client.js');
  const find = (selector) => document.querySelector(selector);
  find('[data-exam-start]').click();
  const [right, wrong] = document.querySelectorAll('[data-exam-questions] input');
  wrong.click();
  expect(find('[data-exam-clock]').textContent).toContain('01:00');

  vi.setSystemTime(new Date('2026-01-01T00:01:02Z'));
  right.click();
  find('[data-exam-submit]').click();
  expect(find('[data-exam-clock]').textContent).toContain('00:00');
  expect(find('[data-exam-summary]').textContent).toContain('0 / 1');
  expect(find('[data-eq-explain]').hidden).toBe(false);
  expect(right.disabled && wrong.disabled && find('[data-exam-submit]').disabled).toBe(true);

  find('[data-exam-retry-missed]').click();
  const retryRight = find('[data-exam-questions] input');
  expect(retryRight.disabled).toBe(false);
  retryRight.click();
  find('[data-exam-submit]').click();
  expect(find('[data-exam-summary]').textContent).toContain('1 / 1');
});
