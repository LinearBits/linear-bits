import { expect, it } from 'vitest';
import { readTopicReviewCopy, topicReviewCopyKey } from './topicReviewDeviceCopy';

it('ignores an unreadable review copy without clearing the stored data', () => {
  const key = topicReviewCopyKey('topic-copy-test');
  localStorage.setItem(key, '{');
  try {
    expect(readTopicReviewCopy('topic-copy-test')).toEqual({});
    expect(localStorage.getItem(key)).toBe('{');
  } finally {
    localStorage.removeItem(key);
  }
});
