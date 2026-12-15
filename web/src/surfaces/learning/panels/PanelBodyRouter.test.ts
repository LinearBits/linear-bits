import { describe, expect, it } from 'vitest';
import { DEFERRED_LEARN_PANEL_KIND_KEYS, LEARN_PANEL_BODIES } from './PanelBodyRouter';
import { DEFERRED_LEARN_PANEL_BODIES } from './learnPanelBodies';
import { getPanelConfig } from '@/core/panelRegistry';

/** Routed in Learn Studio but not addable from panelsConfig:
 *  problem/viz + studio side-slot bodies (jigsaw). */
const UNLISTED_BODY_IDS = new Set(['problem', 'viz', 'jigsaw']);

describe('PANEL_BODIES registry', () => {
  it('every registered body maps to a known panel id in panelsConfig', () => {
    const unknown = Object.keys({
      ...LEARN_PANEL_BODIES,
      ...DEFERRED_LEARN_PANEL_BODIES,
    }).filter((id) => !getPanelConfig(id) && !UNLISTED_BODY_IDS.has(id));
    expect(unknown, `body keys with no panelsConfig entry: ${unknown.join(', ')}`).toEqual([]);
  });

  it('deferred learn kind keys stay in sync with the deferred bodies chunk', () => {
    expect([...DEFERRED_LEARN_PANEL_KIND_KEYS].sort()).toEqual(
      Object.keys(DEFERRED_LEARN_PANEL_BODIES).sort(),
    );
  });
});
