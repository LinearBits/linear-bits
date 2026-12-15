import { describe, expect, it } from 'vitest';
import { studioStageTitle } from './studioStageTitle';

describe('studioStageTitle', () => {
  it('names the studio panels', () => {
    expect(studioStageTitle('problem')).toBe('Brief');
    expect(studioStageTitle('overview')).toBe('Problem');
    expect(studioStageTitle('viz')).toBe('Trace workspace');
    expect(studioStageTitle('design-mermaid')).toBe('Solution blueprints');
  });

  it('keeps raw-kind titles for Notes / Mistakes / Badges', () => {
    expect(studioStageTitle('mistakes')).toBe('Mistakes');
    expect(studioStageTitle('badges')).toBe('Badges');
    expect(studioStageTitle('notes')).toBe('Notes');
  });

  it('uses consolidated titles for Progress / Reference / Inspector', () => {
    expect(studioStageTitle('mastery')).toBe('Progress');
    expect(studioStageTitle('pattern')).toBe('Reference');
    expect(studioStageTitle('diff')).toBe('Inspector');
  });

  it('falls back to the kind for unknown panels', () => {
    expect(studioStageTitle('mystery')).toBe('mystery');
  });
});
