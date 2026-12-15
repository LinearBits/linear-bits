import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NODE_W,
  vizMinWidth,
  vizWireGap,
  LAYOUT_PRESET_META,
} from '@/surfaces/collaboration/canvas';
import { VizEmpty, VizHint, vizText } from '@linear-anim/runtime';
import {
  difficultyTone,
  EmptyState,
  normalizeUiTone,
  UI_TONES,
} from '@linearbits/design/components';
import { chromeText } from '@linearbits/design/ui/chromeTypography';

describe('layout integration', () => {
  it('theater preset uses tighter wire gap than default', () => {
    expect(LAYOUT_PRESET_META.Theater).toBeDefined();
    expect(vizWireGap(NODE_W, 'theater')).toBeLessThan(vizWireGap(NODE_W));
  });

  it('viz min width respects NODE_W', () => {
    expect(vizMinWidth(NODE_W)).toBe(NODE_W);
  });
});

describe('vizKit integration', () => {
  it('renders without hardcoded px font classes', () => {
    const html = renderToStaticMarkup(
      <>
        <VizEmpty />
        <VizHint>hint</VizHint>
      </>,
    );
    expect(html).toContain('No frame.');
    expect(html).not.toMatch(/text-\[(?:10|11|12|13|14|15)px\]/);
    expect(vizText.sm).toContain('--node-fs-sm');
  });
});

describe('design density integration', () => {
  it('EmptyState uses token-based typography', () => {
    const html = renderToStaticMarkup(
      <EmptyState title="Nothing here" hint="Try another filter" />,
    );
    expect(html).toContain('--node-fs-sm');
    expect(html).not.toMatch(/text-\[(?:9|10|11)px\]/);
  });

  it('chromeText scales reference CSS variables for all densities', () => {
    for (const key of ['base', 'sm', 'xs', 'tight', '2xs', 'title'] as const) {
      expect(chromeText[key]).toMatch(/--fs/);
    }
  });

  it('shares a stable semantic tone vocabulary', () => {
    expect(UI_TONES).toEqual(['default', 'accent', 'good', 'warn', 'bad', 'muted']);
    expect(normalizeUiTone('good')).toBe('good');
    expect(normalizeUiTone('unknown', 'muted')).toBe('muted');
    expect(difficultyTone(' Hard ')).toBe('bad');
    expect(difficultyTone('Medium')).toBe('warn');
  });
});
