import { describe, expect, it } from 'vitest';
import { PuzzleIcon } from 'lucide-react';
import type { PanelExtensionDef } from '@/core/panelExtensionTypes';
import { buildPanelExtensionMaps } from './index';

describe('drop-in panel extension maps', () => {
  it('derives registry, icon, sizing, tier, accent, chrome, and lazy body from one definition', () => {
    const ext: PanelExtensionDef = {
      id: 'complexity-sandbox',
      title: 'Complexity Sandbox',
      category: 'Practice',
      modes: ['learn', 'visualize'],
      icon: PuzzleIcon,
      size: { w: 420, estH: 360, cap: 520 },
      tier: 'standard',
      accent: 'var(--good)',
      chrome: { panelMinClass: 'min-h-[320px]' },
      loadBody: async () => ({ default: () => null }),
    };

    const maps = buildPanelExtensionMaps([ext]);
    expect(maps.configs).toEqual([
      {
        id: 'complexity-sandbox',
        title: 'Complexity Sandbox',
        category: 'Practice',
        modes: ['learn', 'visualize'],
        optional: true,
      },
    ]);
    expect(maps.icons['complexity-sandbox']).toBe(PuzzleIcon);
    expect(maps.sizes['complexity-sandbox']).toEqual({ w: 420, estH: 360, cap: 520 });
    expect(maps.tiers['complexity-sandbox']).toBe('standard');
    expect(maps.accents['complexity-sandbox']).toBe('var(--good)');
    expect(maps.chrome['complexity-sandbox']).toEqual({ panelMinClass: 'min-h-[320px]' });
    expect(maps.ids).toEqual(['complexity-sandbox']);
    expect(typeof maps.bodies['complexity-sandbox']).toBe('function');
  });
});
