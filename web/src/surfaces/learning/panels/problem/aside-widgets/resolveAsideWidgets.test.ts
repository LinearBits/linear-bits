import { describe, expect, it } from 'vitest';
import type { AsideWidget } from './types';
import {
  clampAsideWidgetHidden,
  mergeAsideWidgetOrder,
  resolveAsideWidgets,
  visibleAsideWidgets,
} from './resolveAsideWidgets';

function stubWidget(id: string, order: number): AsideWidget {
  return {
    id,
    title: id,
    icon: (() => null) as unknown as AsideWidget['icon'],
    order,
    description: id,
    body: null,
    Preview: () => null,
  };
}

describe('resolveAsideWidgets', () => {
  const available = [
    stubWidget('illustrate', 0),
    stubWidget('remember', 1),
    stubWidget('lowest-bit', 2),
  ];

  it('merges saved order, drops unknown ids, and appends new widgets by default order', () => {
    expect(mergeAsideWidgetOrder(['remember', 'ghost', 'illustrate'], available)).toEqual([
      'remember',
      'illustrate',
      'lowest-bit',
    ]);
  });

  it('seeds newly introduced higher-priority widgets before an existing saved order', () => {
    const withMemory = [
      stubWidget('memory-scene', -40),
      stubWidget('memory-personal-cue', -10),
      ...available.slice(0, 2),
    ];

    expect(mergeAsideWidgetOrder(['remember', 'illustrate'], withMemory)).toEqual([
      'memory-scene',
      'memory-personal-cue',
      'remember',
      'illustrate',
    ]);
  });

  it('drops retired memory ids from a saved order', () => {
    const withMemory = [
      stubWidget('memory-scene', -40),
      stubWidget('memory-personal-cue', -10),
      ...available.slice(0, 2),
    ];

    expect(
      mergeAsideWidgetOrder(
        [
          'memory-scene',
          'memory-recall-route',
          'memory-checks',
          'memory-personal-cue',
          'illustrate',
        ],
        withMemory,
      ),
    ).toEqual(['memory-scene', 'memory-personal-cue', 'illustrate', 'remember']);
  });

  it('clamps hidden to available ids', () => {
    expect(
      clampAsideWidgetHidden(['remember', 'ghost', 'remember'], ['illustrate', 'remember']),
    ).toEqual(['remember']);
  });

  it('filters hidden widgets from the visible deck', () => {
    const ordered = available;
    expect(visibleAsideWidgets(ordered, ['remember']).map((widget) => widget.id)).toEqual([
      'illustrate',
      'lowest-bit',
    ]);
  });

  it('keeps pinned widgets out of paging and ignores hide prefs for them', () => {
    const withPinned = [
      stubWidget('memory-scene', -40),
      { ...stubWidget('memory-personal-cue', -10), pinned: true },
      ...available.slice(0, 2),
    ];
    const resolved = resolveAsideWidgets(withPinned, {
      order: ['memory-scene', 'memory-personal-cue', 'illustrate', 'remember'],
      hidden: ['memory-personal-cue', 'illustrate'],
    });
    expect(resolved.hidden).toEqual(['illustrate']);
    expect(resolved.pinned.map((widget) => widget.id)).toEqual(['memory-personal-cue']);
    expect(resolved.visible.map((widget) => widget.id)).toEqual(['memory-scene', 'remember']);
  });

  it('resolves order + visibility together', () => {
    const resolved = resolveAsideWidgets(available, {
      order: ['lowest-bit', 'illustrate'],
      hidden: ['illustrate', 'ghost'],
    });
    expect(resolved.order).toEqual(['lowest-bit', 'illustrate', 'remember']);
    expect(resolved.hidden).toEqual(['illustrate']);
    expect(resolved.visible.map((widget) => widget.id)).toEqual(['lowest-bit', 'remember']);
    expect(resolved.pinned).toEqual([]);
  });
});
