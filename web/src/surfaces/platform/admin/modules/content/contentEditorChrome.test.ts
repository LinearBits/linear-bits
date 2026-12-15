import { describe, expect, it } from 'vitest';
import { editorFailureMessage } from './contentEditorChrome';

describe('editorFailureMessage', () => {
  it('prefers Error.message over the fallback', () => {
    expect(editorFailureMessage(new Error('disk full'), 'Save failed')).toBe('disk full');
  });

  it('uses the fallback when the thrown value is not an Error', () => {
    expect(editorFailureMessage('disk full', 'Save failed')).toBe('Save failed');
    expect(editorFailureMessage(null, 'Save failed')).toBe('Save failed');
  });
});
