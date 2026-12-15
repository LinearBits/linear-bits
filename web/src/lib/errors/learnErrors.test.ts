import { describe, expect, it } from 'vitest';
import { learnErrors } from './learnErrors';

describe('learnErrors', () => {
  it('maps session error kinds to user copy', () => {
    expect(learnErrors.session.forKind('generate')).toBe(learnErrors.session.generateFailed);
    expect(learnErrors.session.forKind('save')).toBe(learnErrors.session.saveFailed);
  });
});
