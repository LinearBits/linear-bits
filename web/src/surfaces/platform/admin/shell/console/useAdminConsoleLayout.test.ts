import { describe, expect, it } from 'vitest';
import { parseAdminConsoleView } from './useAdminConsoleLayout';

describe('parseAdminConsoleView', () => {
  it('reads the view from current and legacy records', () => {
    expect(parseAdminConsoleView(JSON.stringify({ version: 1, presetId: 'ledgers' }))).toBe(
      'ledgers',
    );
    expect(
      parseAdminConsoleView(
        JSON.stringify({
          version: 1,
          presetId: 'ops',
          unplugged: ['a'],
          collapsed: ['panel:b'],
          maximizedId: null,
          locked: true,
          panelOrder: { ops: ['panel:b'] },
        }),
      ),
    ).toBe('ops');
  });

  it('rejects missing, corrupt and empty records', () => {
    expect(parseAdminConsoleView(null)).toBeNull();
    expect(parseAdminConsoleView('{not json')).toBeNull();
    expect(parseAdminConsoleView('[]')).toBeNull();
    expect(parseAdminConsoleView(JSON.stringify({ presetId: 7 }))).toBeNull();
    expect(parseAdminConsoleView(JSON.stringify({ presetId: '' }))).toBeNull();
  });
});
