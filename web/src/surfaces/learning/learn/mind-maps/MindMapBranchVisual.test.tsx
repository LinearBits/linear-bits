/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MIND_MAP_ATLAS_TABS, type MindMapAtlasTabId } from './mindMapAtlasData';
import {
  MIND_MAP_BRANCH_VISUALS,
  MindMapBranchVisual,
  mindMapBranchVisualSpec,
} from './MindMapBranchVisual';

describe('MindMapBranchVisual', () => {
  it('maps every one of the 88 composite branch keys without a fallback', () => {
    const expectedKeys = MIND_MAP_ATLAS_TABS.flatMap((tab) =>
      tab.branches.map((branch) => `${tab.id}/${branch.id}`),
    );
    const visualKeys = MIND_MAP_ATLAS_TABS.flatMap((tab) =>
      Object.keys(MIND_MAP_BRANCH_VISUALS[tab.id]).map((branchId) => `${tab.id}/${branchId}`),
    );

    expect(expectedKeys).toHaveLength(88);
    expect(new Set(expectedKeys).size).toBe(88);
    expect(visualKeys.sort()).toEqual(expectedKeys.sort());
  });

  it('gives each map four distinct semantic signatures and uses a broad visual vocabulary', () => {
    const motifKinds = new Set<string>();

    MIND_MAP_ATLAS_TABS.forEach((tab) => {
      const signatures = tab.branches.map((branch) => {
        const spec = mindMapBranchVisualSpec(tab.id, branch.id);
        motifKinds.add(spec.kind);
        return `${spec.kind}-${spec.variant}`;
      });
      expect(new Set(signatures).size).toBe(4);
    });

    expect(motifKinds.size).toBeGreaterThanOrEqual(20);
  });

  it('renders a contained decorative SVG for every active branch scene', () => {
    const { container } = render(
      <>
        {MIND_MAP_ATLAS_TABS.flatMap((tab) =>
          tab.branches.map((branch) => (
            <MindMapBranchVisual
              key={`${tab.id}/${branch.id}`}
              tabId={tab.id as MindMapAtlasTabId}
              branchId={branch.id}
            />
          )),
        )}
      </>,
    );

    const visuals = screen.getAllByTestId('mind-map-branch-visual');
    expect(visuals).toHaveLength(88);
    expect(new Set(visuals.map((visual) => visual.dataset.visualKey)).size).toBe(88);

    const svgs = Array.from(container.querySelectorAll('svg'));
    expect(svgs).toHaveLength(88);
    svgs.forEach((svg) => {
      expect(svg.getAttribute('viewBox')).toBe('0 0 240 72');
      expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
      expect(svg.getAttribute('focusable')).toBe('false');
    });
    expect(container.querySelectorAll('svg [id]')).toHaveLength(0);
  });
});
