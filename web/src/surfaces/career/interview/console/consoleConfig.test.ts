// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import {
  FEATURE_CATALOG,
  defaultConsoleConfig,
  getConsoleConfig,
  normalizeConsoleConfig,
  patchConsoleConfig,
  resetConsoleConfig,
  setFeatureEnabled,
} from './consoleConfig';

afterEach(() => resetConsoleConfig());

describe('console config', () => {
  it('defaults every feature on with the default rubric + provider', () => {
    const cfg = defaultConsoleConfig();
    expect(FEATURE_CATALOG).toHaveLength(18);
    for (const f of FEATURE_CATALOG) expect(cfg.features[f.key]).toBe(true);
    expect(cfg.rubricTemplateId).toBe('balanced');
    expect(cfg.analysisProviderId).toBe('deterministic');
  });

  it('ships the wave-2 modules default-enabled in their groups', () => {
    const cfg = defaultConsoleConfig();
    const groupOf = (key: string) => FEATURE_CATALOG.find((f) => f.key === key)?.group;
    expect(groupOf('recordingLibrary')).toBe('Recording & Capture');
    expect(groupOf('recordingLibrary')).toBe('Recording & Capture');
    expect(groupOf('noteThreads')).toBe('Evaluation');
    expect(groupOf('practiceMode')).toBe('Pacing & Config');
    expect(cfg.features.recordingLibrary).toBe(true);
    expect(cfg.features.recordingLibrary).toBe(true);
    expect(cfg.features.noteThreads).toBe(true);
    expect(cfg.features.practiceMode).toBe(true);
  });

  it('groups the features into the five console groups', () => {
    const groups = new Set(FEATURE_CATALOG.map((f) => f.group));
    expect(groups).toEqual(
      new Set([
        'Prep & Intelligence',
        'Question Toolkit',
        'Evaluation',
        'Recording & Capture',
        'Pacing & Config',
      ]),
    );
  });

  it('patches + toggles features and persists', () => {
    setFeatureEnabled('debrief', false);
    expect(getConsoleConfig().features.debrief).toBe(false);
    patchConsoleConfig({ rubricTemplateId: 'coding' });
    expect(getConsoleConfig().rubricTemplateId).toBe('coding');
    // other features untouched
    expect(getConsoleConfig().features.resumeAnalysis).toBe(true);
  });

  it('normalizes malformed stored data back to a complete config', () => {
    const cfg = normalizeConsoleConfig({ features: { debrief: false }, rubricTemplateId: 42 });
    expect(cfg.features.debrief).toBe(false);
    expect(cfg.features.resumeAnalysis).toBe(true);
    expect(cfg.rubricTemplateId).toBe('balanced'); // rejected the number
  });
});
