import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { problemCanvasUrl } from './problemCanvasUrl';

describe('problemCanvasUrl', () => {
  const original = globalThis.location;

  beforeEach(() => {
    // @ts-expect-error mocking location
    globalThis.location = { origin: 'https://test.app', pathname: '/', hash: '', search: '' };
  });

  afterEach(() => {
    globalThis.location = original;
  });

  it('builds an interview canvas URL for the problem', () => {
    const url = problemCanvasUrl('prep-math-add-binary');
    expect(url).toBe('https://test.app/interview?item=prep-math-add-binary');
  });
});
