import { describe, expect, it } from 'vitest';
import { isValidEmail, isValidOtp, isValidPhone, isValidUsername } from './authValidation';

describe('isValidEmail', () => {
  it.each(['you@example.com', '  ada.lovelace@linearbits.com  ', 'user+tag@sub.domain.co'])(
    'accepts %s',
    (value) => {
      expect(isValidEmail(value)).toBe(true);
    },
  );

  it.each(['', 'not-an-email', '@missing.local', 'spaces @here.com', 'a@b'])(
    'rejects %s',
    (value) => {
      expect(isValidEmail(value)).toBe(false);
    },
  );
});

describe('isValidUsername', () => {
  it.each(['ada', '  Ada.Lovelace  ', 'user_name-1'])('accepts %s', (value) => {
    expect(isValidUsername(value)).toBe(true);
  });

  it.each(['ab', '_starts_bad', 'has space', 'a'.repeat(31)])('rejects %s', (value) => {
    expect(isValidUsername(value)).toBe(false);
  });
});

describe('isValidPhone', () => {
  it.each(['+14155552671', '  +442071838750  '])('accepts %s', (value) => {
    expect(isValidPhone(value)).toBe(true);
  });

  it.each(['4155552671', '+0123456789', '+1', ''])('rejects %s', (value) => {
    expect(isValidPhone(value)).toBe(false);
  });
});

describe('isValidOtp', () => {
  it.each(['1234', '  123456  ', '1234567890'])('accepts %s', (value) => {
    expect(isValidOtp(value)).toBe(true);
  });

  it.each(['123', 'abc123', ''])('rejects %s', (value) => {
    expect(isValidOtp(value)).toBe(false);
  });
});
