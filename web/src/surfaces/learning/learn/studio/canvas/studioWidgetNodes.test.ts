import { describe, expect, it } from 'vitest';
import {
  STUDIO_WIDGET_NODE_IDS,
  studioWidgetSetKey,
  studioWidgetsForStage,
} from './studioWidgetNodes';
import { modeOptional } from '@/core/panelRegistry';
import { STUDIO_TABS } from '@/lib/canvas/studioTabs';

describe('studioWidgetSetKey', () => {
  it('is order-independent so arrange-mode preserve is not blocked', () => {
    expect(studioWidgetSetKey([])).toBe(studioWidgetSetKey([]));
    expect(studioWidgetSetKey(STUDIO_WIDGET_NODE_IDS)).toBe('');
  });

  it('changes when a widget is removed', () => {
    expect(studioWidgetSetKey(['notes'])).not.toBe(studioWidgetSetKey([]));
  });
});

describe('studio widget titles', () => {
  it('keeps Path, Badges, Mistakes, and Notes out of the mosaic widget row and tab catalog', () => {
    expect(STUDIO_TABS.some((tab) => tab.id === 'path')).toBe(false);
    expect(STUDIO_TABS.some((tab) => tab.id === 'badges')).toBe(false);
    expect(STUDIO_TABS.some((tab) => tab.id === 'mistakes')).toBe(false);
    expect(STUDIO_TABS.some((tab) => tab.id === 'notes')).toBe(false);
    expect(STUDIO_TABS.some((tab) => tab.id === 'simulate')).toBe(false);
    expect(STUDIO_TABS.some((tab) => tab.id === 'cases')).toBe(false);
    expect(STUDIO_WIDGET_NODE_IDS).toEqual([]);
    // Mistakes stays in panelRegistry for body routing but is not addable.
    expect(modeOptional('learn')).not.toContain('mistakes');
    expect(modeOptional('learn')).not.toContain('notes');
  });
});

describe('studioWidgetsForStage', () => {
  it('never seeds a bottom widget band', () => {
    expect(studioWidgetsForStage('run')).toEqual([]);
    expect(studioWidgetsForStage('overview')).toEqual([]);
    expect(studioWidgetsForStage('practice')).toEqual([]);
    expect(studioWidgetsForStage('practice', new Set(['notes']))).toEqual([]);
  });
});
