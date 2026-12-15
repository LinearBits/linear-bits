import { describe, expect, it } from 'vitest';
import { getPanelConfig } from '@/core/panelRegistry';
import { INTERVIEW_PANEL_BODIES } from './interviewPanelBodies';

describe('INTERVIEW_PANEL_BODIES registry', () => {
  it('every registered interview body maps to a known panel id in panelsConfig', () => {
    const unknown = Object.keys(INTERVIEW_PANEL_BODIES).filter((id) => !getPanelConfig(id));
    expect(unknown, `body keys with no panelsConfig entry: ${unknown.join(', ')}`).toEqual([]);
  });
});
