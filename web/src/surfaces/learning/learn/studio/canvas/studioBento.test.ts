import { describe, expect, it } from 'vitest';
import {
  BENTO_GAP,
  BENTO_PAD,
  HERO_MIN_W,
  PROBLEM_HEIGHT_RATIO,
  PROBLEM_MIN_H,
  PROBLEM_MIN_W,
  PROBLEM_STACK_MAX_H,
  PROBLEM_WIDTH_RATIO,
  STUDIO_PANEL_RAIL_H,
  STUDIO_PANEL_RAIL_W,
  WIDGET_ROW_MAX_H,
  WIDGET_ROW_MIN_H,
  alignWidgetColumnsToParents,
  bentoRects,
  mosaicWithWidgetRow,
  widgetRowHeight,
  widgetRowRects,
  type BentoSpec,
} from './studioBento';

const FLOW: BentoSpec[] = [
  { id: 'problem', role: 'problem' },
  { id: 'workspace', role: 'hero' },
];

describe('bentoRects — landscape workflow', () => {
  const size = { width: 1280, height: 800 };
  const rects = bentoRects(FLOW, size, 'LR');

  it('gives the brief ~50% width and the workspace the remainder in landscape', () => {
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;
    const innerW = size.width - BENTO_PAD * 2;
    const available = innerW - BENTO_GAP;
    const expected = Math.floor(available * PROBLEM_WIDTH_RATIO);

    expect(problem.x).toBe(BENTO_PAD);
    expect(workspace.x).toBe(problem.x + problem.w + BENTO_GAP);
    expect(problem.w).toBe(expected);
    expect(problem.w / available).toBeCloseTo(PROBLEM_WIDTH_RATIO, 2);
    expect(workspace.w).toBe(innerW - problem.w - BENTO_GAP);
    expect(workspace.w).toBeGreaterThanOrEqual(HERO_MIN_W);
    expect(workspace.w).toBe(problem.w);
    expect(problem.h).toBe(size.height - BENTO_PAD * 2);
    expect(workspace.h).toBe(problem.h);
  });

  it('caps the brief so the hero keeps HERO_MIN_W on a landscape-min stage', () => {
    const tight = { width: 960, height: 720 };
    const rectsTight = bentoRects(FLOW, tight, 'LR');
    const problem = rectsTight.get('problem')!;
    const workspace = rectsTight.get('workspace')!;
    const available = tight.width - BENTO_PAD * 2 - BENTO_GAP;

    // 50% would leave the hero under HERO_MIN_W — clamp brief down.
    expect(Math.floor(available * PROBLEM_WIDTH_RATIO)).toBeGreaterThan(available - HERO_MIN_W);
    expect(problem.w).toBe(available - HERO_MIN_W);
    expect(workspace.w).toBe(HERO_MIN_W);
    expect(problem.w).toBeGreaterThanOrEqual(PROBLEM_MIN_W);
  });

  it('uses every horizontal pixel inside the padded stage', () => {
    const workspace = rects.get('workspace')!;
    expect(workspace.x + workspace.w).toBe(size.width - BENTO_PAD);
  });
});

describe('bentoRects — compact workflow', () => {
  it('stacks brief above workspace at a readable width and height', () => {
    const size = { width: 760, height: 1000 };
    const rects = bentoRects(FLOW, size, 'LR');
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;
    const innerH = size.height - BENTO_PAD * 2;
    const available = innerH - BENTO_GAP;
    const expectedH = Math.min(
      PROBLEM_STACK_MAX_H,
      Math.max(PROBLEM_MIN_H, Math.round(available * PROBLEM_HEIGHT_RATIO)),
    );

    expect(problem.y).toBeLessThan(workspace.y);
    expect(problem.w).toBe(size.width - BENTO_PAD * 2);
    expect(workspace.w).toBe(problem.w);
    expect(problem.h).toBe(expectedH);
    expect(problem.h).toBeGreaterThanOrEqual(PROBLEM_MIN_H);
    expect(workspace.h).toBe(available - problem.h);
  });

  it('keeps every panel inside a phone-sized canvas', () => {
    const size = { width: 320, height: 320 };
    const rects = bentoRects(FLOW, size, 'TB');

    for (const rect of rects.values()) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w).toBeLessThanOrEqual(size.width);
      expect(rect.y + rect.h).toBeLessThanOrEqual(size.height);
    }
    // Soft floor when both document mins cannot fit — still taller than a rail.
    expect(rects.get('problem')!.h).toBeGreaterThanOrEqual(96);
  });

  it('adapts to short landscape phone heights without overflow', () => {
    const size = { width: 700, height: 220 };
    const rects = bentoRects(FLOW, size, 'LR', { top: 12, right: 12, bottom: 52, left: 12 });

    for (const rect of rects.values()) {
      expect(rect.y + rect.h).toBeLessThanOrEqual(size.height - 52);
    }
  });

  it('respects chrome insets so mosaic panels clear the modes dock', () => {
    const size = { width: 1280, height: 800 };
    const inset = { top: BENTO_PAD, right: BENTO_PAD, bottom: BENTO_PAD + 44, left: BENTO_PAD };
    const rects = bentoRects(FLOW, size, 'LR', inset);
    for (const rect of rects.values()) {
      expect(rect.y).toBeGreaterThanOrEqual(inset.top);
      expect(rect.y + rect.h).toBeLessThanOrEqual(size.height - inset.bottom);
      expect(rect.x + rect.w).toBeLessThanOrEqual(size.width - inset.right);
    }
  });
});

describe('bentoRects — solo hero', () => {
  it('lets a single hero fill the stage', () => {
    const rect = bentoRects(
      [{ id: 'workspace', role: 'hero' }],
      { width: 1000, height: 700 },
      'LR',
    ).get('workspace')!;
    expect(rect.w).toBe(1000 - BENTO_PAD * 2);
    expect(rect.h).toBe(700 - BENTO_PAD * 2);
  });

  it('solo hero fills the stage when no brief slot is provided', () => {
    const size = { width: 1280, height: 800 };
    const rects = bentoRects([{ id: 'workspace', role: 'hero' }], size, 'LR');
    expect(rects.has('problem')).toBe(false);
    expect(rects.get('workspace')).toEqual({
      x: BENTO_PAD,
      y: BENTO_PAD,
      w: size.width - BENTO_PAD * 2,
      h: size.height - BENTO_PAD * 2,
    });
  });
});

describe('bentoRects — collapsed icon rail', () => {
  const size = { width: 1280, height: 800 };

  it('collapses the problem brief to a rail and expands the workspace', () => {
    const rects = bentoRects(FLOW, size, 'LR', undefined, { collapsedId: 'problem' });
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;

    expect(problem.w).toBe(STUDIO_PANEL_RAIL_W);
    expect(workspace.w).toBe(size.width - BENTO_PAD * 2 - STUDIO_PANEL_RAIL_W - BENTO_GAP);
    expect(workspace.x).toBe(problem.x + problem.w + BENTO_GAP);
  });

  it('collapses the workspace to a rail and expands the brief', () => {
    const rects = bentoRects(FLOW, size, 'LR', undefined, { collapsedId: 'workspace' });
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;

    expect(workspace.w).toBe(STUDIO_PANEL_RAIL_W);
    expect(problem.w).toBe(size.width - BENTO_PAD * 2 - STUDIO_PANEL_RAIL_W - BENTO_GAP);
  });

  it('collapses the problem to a horizontal strip when stacked', () => {
    const stacked = { width: 760, height: 1000 };
    const rects = bentoRects(FLOW, stacked, 'LR', undefined, { collapsedId: 'problem' });
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;

    expect(problem.h).toBe(STUDIO_PANEL_RAIL_H);
    expect(problem.w).toBe(stacked.width - BENTO_PAD * 2);
    expect(workspace.y).toBe(problem.y + problem.h + BENTO_GAP);
  });
});

const WIDGETS = ['notes'] as const;

describe('widgetRowRects', () => {
  const size = { width: 1280, height: 800 };

  it('lays out Notes as a full-width bottom band', () => {
    const rects = widgetRowRects(WIDGETS, size);
    const notes = rects.get('notes')!;
    const innerW = size.width - BENTO_PAD * 2;
    const innerH = size.height - BENTO_PAD * 2;
    const rowH = widgetRowHeight(innerH, 1);

    expect(rowH).toBeGreaterThanOrEqual(WIDGET_ROW_MIN_H);
    expect(rowH).toBeLessThanOrEqual(WIDGET_ROW_MAX_H);
    expect(notes.h).toBe(rowH);
    expect(notes.w).toBe(innerW);
    expect(notes.y).toBe(size.height - BENTO_PAD - rowH);
    expect(rects.has('mistakes')).toBe(false);
  });

  it('still splits equally when multiple ids are passed (generic helper)', () => {
    const rects = widgetRowRects(['a', 'b'], size);
    const a = rects.get('a')!;
    const b = rects.get('b')!;
    const innerW = size.width - BENTO_PAD * 2;
    expect(Math.abs(a.w - b.w)).toBeLessThanOrEqual(1);
    expect(b.x).toBe(a.x + a.w + BENTO_GAP);
    expect(b.x + b.w).toBe(BENTO_PAD + innerW);
  });

  it('returns an empty map when there are no widgets', () => {
    expect(widgetRowRects([], size).size).toBe(0);
  });
});

describe('mosaicWithWidgetRow', () => {
  const size = { width: 1280, height: 800 };

  it('parks Notes under the brief and keeps the hero at full height', () => {
    const rects = mosaicWithWidgetRow(FLOW, WIDGETS, size, 'LR');
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;
    const notes = rects.get('notes')!;
    const plain = bentoRects(FLOW, size, 'LR');
    const plainHero = plain.get('workspace')!;

    expect(problem.y + problem.h).toBeLessThanOrEqual(notes.y - BENTO_GAP);
    expect(notes.y + notes.h).toBe(size.height - BENTO_PAD);
    expect(notes.x).toBe(problem.x);
    expect(notes.w).toBe(problem.w);
    expect(rects.has('mistakes')).toBe(false);
    // Asymmetric: workspace keeps the full-height column from a plain mosaic.
    expect(workspace.h).toBe(plainHero.h);
    expect(workspace.y + workspace.h).toBeGreaterThan(notes.y);
    expect(problem.h).toBeLessThan(workspace.h);
  });

  it('matches bentoRects when the widget row is empty', () => {
    const withWidgets = mosaicWithWidgetRow(FLOW, [], size, 'LR');
    const plain = bentoRects(FLOW, size, 'LR');
    expect(withWidgets.get('problem')).toEqual(plain.get('problem'));
    expect(withWidgets.get('workspace')).toEqual(plain.get('workspace'));
    expect(withWidgets.has('notes')).toBe(false);
  });

  it('respects chrome insets so widgets clear the modes dock', () => {
    const inset = { top: BENTO_PAD, right: BENTO_PAD, bottom: BENTO_PAD + 44, left: BENTO_PAD };
    const rects = mosaicWithWidgetRow(FLOW, WIDGETS, size, 'LR', inset);
    for (const rect of rects.values()) {
      expect(rect.y).toBeGreaterThanOrEqual(inset.top);
      expect(rect.y + rect.h).toBeLessThanOrEqual(size.height - inset.bottom);
    }
  });

  it('stacks the workflow above a full-width Notes band on a narrow stage', () => {
    const stacked = { width: 760, height: 1000 };
    const rects = mosaicWithWidgetRow(FLOW, WIDGETS, stacked, 'LR');
    const problem = rects.get('problem')!;
    const workspace = rects.get('workspace')!;
    const notes = rects.get('notes')!;

    expect(problem.y).toBeLessThan(workspace.y);
    expect(workspace.y + workspace.h).toBeLessThanOrEqual(notes.y - BENTO_GAP);
    expect(notes.w).toBe(stacked.width - BENTO_PAD * 2);
    expect(rects.has('mistakes')).toBe(false);
  });
});

describe('alignWidgetColumnsToParents', () => {
  it('parks Notes under the brief after a spine flush', () => {
    const rects = new Map([['notes', { x: 10, y: 400, w: 600, h: 180 }]]);
    const problemRect = { x: 10, y: 10, w: 280, h: 380 };
    const heroRect = { x: 290, y: 10, w: 340, h: 570 };
    alignWidgetColumnsToParents({
      rects,
      problemRect,
      heroRect,
      widgetIds: ['notes'],
    });
    expect(rects.get('notes')).toMatchObject({ x: 10, w: 280 });
  });

  it('no-ops on stacked stages', () => {
    const notes = { x: 10, y: 700, w: 600, h: 180 };
    const rects = new Map([['notes', notes]]);
    alignWidgetColumnsToParents({
      rects,
      problemRect: { x: 10, y: 10, w: 600, h: 340 },
      heroRect: { x: 10, y: 360, w: 600, h: 320 },
      widgetIds: ['notes'],
    });
    expect(rects.get('notes')).toEqual(notes);
  });
});
