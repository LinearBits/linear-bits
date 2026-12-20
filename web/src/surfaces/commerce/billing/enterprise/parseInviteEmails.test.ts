import { describe, expect, it } from 'vitest';
import { parseInviteEmails } from './parseInviteEmails';

describe('parseInviteEmails', () => {
  it('reads lines, commas, spaces and pasted contacts, once each', () => {
    expect(
      parseInviteEmails('a@x.com, B@x.com\nSam Lee <sam@x.com>; a@x.com\n\nc@x.com d@x.com'),
    ).toEqual({
      emails: ['a@x.com', 'b@x.com', 'sam@x.com', 'c@x.com', 'd@x.com'],
      invalid: [],
    });
  });

  it('reports what is not an address instead of dropping it', () => {
    expect(parseInviteEmails('a@x.com, sam, b@x')).toEqual({
      emails: ['a@x.com'],
      invalid: ['sam', 'b@x'],
    });
  });
});
