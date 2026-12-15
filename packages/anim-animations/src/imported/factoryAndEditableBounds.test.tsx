/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeImportedPluginWithSimulator } from './factory';
import { unionFindPlugin } from '../union-find';
import { simulator as unionFindPrimCutScanSim } from '../curatedAlternatives/union-find--prim-cut-scan';
import { maxSubarraySumKPlugin } from '../max-subarray-sum-k';

describe('imported simulator fallback Inspector and editable animation bounds', () => {
  it('renders a safe fallback Inspector when a ProblemSimulator omits sim.Inspector', () => {
    const plugin = makeImportedPluginWithSimulator(
      {
        id: 'imp-1-two-sum',
        number: '1',
        title: 'Two Sum',
        difficulty: 'Easy',
        category: 'array',
        categoryTitle: 'Arrays',
        course: 'dsa',
        courseIcon: 'layers',
        tags: ['array'],
        pattern: 'Hash Map',
        visual: '',
        time: 'O(n)',
        space: 'O(n)',
        code: 'package main',
        notes: '',
        approaches: '',
        variants: [],
      },
      {
        inputs: [{ id: 's1', label: 'Sample', value: { nums: [2, 7] } }],
        record: () => [{ move: { type: 'INIT', note: 'n', caption: 'c' }, state: { step: 0 } }],
        View: () => <div>sim-view</div>,
      },
    );
    const frames = plugin.record(plugin.inputs[0]!.value);
    const Inspector = plugin.Inspector!;
    render(<Inspector frame={frames[0]!} selectedNode={null} />);
    expect(screen.getByText('#1')).toBeTruthy();
    expect(screen.getByText('Easy')).toBeTruthy();
  });

  it('adapts union-find and prim-cut-scan to editable n < 5 and n > 5 without crashing or dropping node coordinates', () => {
    const base = unionFindPlugin.inputs[0]!.value;
    const shrunk = unionFindPlugin.record({ ...base, n: 3 });
    expect(shrunk[shrunk.length - 1]?.state.pos).toHaveLength(3);
    expect(shrunk[shrunk.length - 1]?.state.parent).toHaveLength(3);

    const grown = unionFindPlugin.record({ ...base, n: 8 });
    expect(grown[grown.length - 1]?.state.pos).toHaveLength(8);

    const cutShrunk = unionFindPrimCutScanSim.record({ ...base, n: 2 });
    expect((cutShrunk[cutShrunk.length - 1]?.state as { pos: unknown[] }).pos).toHaveLength(2);
  });

  it('guards max-subarray-sum-k when editable k exceeds values.length instead of producing NaN', () => {
    const frames = maxSubarraySumKPlugin.record({ values: [2, 1, 5], k: 4 });
    const last = frames[frames.length - 1]!;
    expect(Number.isNaN(last.state.sum)).toBe(false);
    expect(Number.isNaN(last.state.best)).toBe(false);
    expect(maxSubarraySumKPlugin.verdict?.(frames)).toEqual({ ok: false, label: 'k > n' });
  });
});
