import { beforeEach, describe, expect, it } from 'vitest';
import { __resetAsideWidgetPrefsForTests, clampAsideWidgetPrefs } from './asideWidgetPrefs';

describe('asideWidgetPrefs', () => {
  beforeEach(() => {
    __resetAsideWidgetPrefsForTests();
  });

  it('clamps order/hidden to unique non-empty strings', () => {
    expect(
      clampAsideWidgetPrefs({
        order: ['remember', '', 'remember', 'memory-scene'],
        hidden: ['ghost', 'ghost', ''],
      }),
    ).toEqual({
      order: ['remember', 'memory-scene', 'sample-code'],
      hidden: ['ghost'],
    });
  });

  it('inserts sample-code after memory-scene when older prefs omit it', () => {
    expect(
      clampAsideWidgetPrefs({
        order: ['memory-scene', 'lowest-bit'],
      }),
    ).toEqual({
      order: ['memory-scene', 'sample-code', 'lowest-bit'],
      hidden: [],
    });
  });

  it('falls back to default order when order is empty', () => {
    expect(clampAsideWidgetPrefs({ order: [] })).toEqual({
      order: ['memory-scene', 'sample-code', 'lowest-bit'],
      hidden: [],
    });
  });
});
