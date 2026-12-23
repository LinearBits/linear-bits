import { describe, expect, it } from 'vitest';
import { GaugeIcon } from 'lucide-react';
import { distinctAdminViews, resolveAdminPanelColumns } from './adminConsoleLayout';
import type { AdminChannelDef, AdminLayoutPreset } from './types';

const channel = (kind: string, extra: Partial<AdminChannelDef> = {}): AdminChannelDef => ({
  kind,
  label: kind.toUpperCase(),
  icon: GaugeIcon,
  accent: '#000',
  ...extra,
});

const preset = (id: string, ...columns: string[][]): AdminLayoutPreset => ({
  id,
  label: id,
  columns: columns.map((kinds) => ({ kinds, weight: 1 / columns.length })),
});

describe('distinctAdminViews', () => {
  const channels = ['a', 'b', 'c', 'd'].map((kind) => channel(kind));

  it('drops presets that only rearrange panels an earlier view shows', () => {
    const views = distinctAdminViews(
      [preset('overview', ['a', 'b']), preset('ops', ['b'], ['a']), preset('ledgers', ['c', 'a'])],
      'overview',
      channels,
    );
    expect(views.map((view) => view.id)).toEqual(['overview', 'ledgers']);
  });

  it('always keeps the default, even when it is declared last', () => {
    const views = distinctAdminViews(
      [preset('focus', ['a']), preset('tokens', ['d']), preset('catalog', ['a', 'b'])],
      'catalog',
      channels,
    );
    expect(views.map((view) => view.id)).toEqual(['tokens', 'catalog']);
  });

  it('ignores panels that no channel declares', () => {
    const views = distinctAdminViews(
      [preset('overview', ['a']), preset('ghost', ['a', 'zzz'])],
      'overview',
      [channel('a')],
    );
    expect(views.map((view) => view.id)).toEqual(['overview']);
  });

  it('merges notes sentence by sentence, never repeating a shared caveat', () => {
    const views = distinctAdminViews(
      [
        {
          ...preset('overview', ['a']),
          info: { summary: 'All.', note: 'Polls every 30s. Owners only.' },
        },
        {
          ...preset('ops', ['a']),
          info: { summary: 'Ops.', note: 'Polls every 30s. Cached 20s.' },
        },
        { ...preset('lone', ['b']) },
        { ...preset('lone-help', ['b']), info: { summary: 'B.', note: 'Kept.' } },
      ],
      'overview',
      channels,
    );
    expect(views[0]?.info?.note).toBe('Polls every 30s. Owners only. Cached 20s.');
    // A host with no help of its own takes the dropped preset's whole card, note included.
    expect(views[1]?.info).toEqual({ summary: 'B.', note: 'Kept.' });
  });

  it("folds a dropped preset's help into the view that shows its panels", () => {
    const views = distinctAdminViews(
      [
        {
          ...preset('overview', ['a', 'b']),
          info: { summary: 'All.', points: ['One'], note: 'N1' },
        },
        {
          ...preset('focus', ['b']),
          info: { summary: 'Focus.', points: ['One', 'Two'], note: 'N2' },
        },
        { ...preset('ledgers', ['c']), info: { summary: 'Ledgers.' } },
      ],
      'overview',
      channels,
    );
    expect(views.map((view) => view.id)).toEqual(['overview', 'ledgers']);
    expect(views[0]?.info).toEqual({ summary: 'All.', points: ['One', 'Two'], note: 'N1 N2' });
    expect(views[1]?.info).toEqual({ summary: 'Ledgers.' });
  });

  it('falls back to the first preset for an unknown default', () => {
    expect(distinctAdminViews([preset('one', ['a'])], 'missing', channels)[0]?.id).toBe('one');
    expect(distinctAdminViews([], 'missing', channels)).toEqual([]);
  });
});

describe('resolveAdminPanelColumns', () => {
  it('resolves a view into weighted columns in declared order', () => {
    const columns = resolveAdminPanelColumns(
      [channel('a'), channel('b'), channel('c')],
      preset('overview', ['b', 'a'], ['c']),
    );
    expect(columns.map((column) => column.panels.map((panel) => panel.id))).toEqual([
      ['panel:b', 'panel:a'],
      ['panel:c'],
    ]);
    expect(columns[0]?.panels[0]?.data).toEqual({ kind: 'b', title: 'B', accent: '#000' });
  });

  it('skips unknown channels and drops emptied columns', () => {
    const columns = resolveAdminPanelColumns(
      [channel('a')],
      preset('overview', ['a', 'missing'], ['b']),
    );
    expect(columns.map((column) => column.id)).toEqual(['column:0']);
    expect(columns[0]?.panels.map((panel) => panel.id)).toEqual(['panel:a']);
  });
});
