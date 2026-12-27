import { describe, expect, it } from 'vitest';
import { capitalize, slugify } from './textCase';

describe('capitalize', () => {
  it('uppercases the first character and leaves empty strings intact', () => {
    expect(capitalize('')).toBe('');
    expect(capitalize('hello')).toBe('Hello');
    expect(capitalize('Already')).toBe('Already');
    expect(capitalize('a')).toBe('A');
  });
});

describe('slugify', () => {
  it('normalizes ASCII kebab-case slugs and respects maxLength', () => {
    expect(slugify('  Hello, World!  ')).toBe('hello-world');
    expect(slugify('---foo___bar---')).toBe('foo-bar');
    expect(slugify('One Two Three Four', 7)).toBe('one-two');
    expect(slugify('!!!')).toBe('');
  });
});
