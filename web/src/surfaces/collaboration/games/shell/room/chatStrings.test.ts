import { describe, expect, it } from 'vitest';
import { unreadLabel } from './chatStrings';

describe('unreadLabel', () => {
  it('names the unread count with a count-aware noun in English', () => {
    expect(unreadLabel('en', 1)).toBe('1 unread message');
    expect(unreadLabel('en', 4)).toBe('4 unread messages');
  });

  it('keeps the number in the Arabic label', () => {
    expect(unreadLabel('ar', 7)).toContain('7');
    expect(unreadLabel('ar', 7)).not.toBe(unreadLabel('en', 7));
  });
});
