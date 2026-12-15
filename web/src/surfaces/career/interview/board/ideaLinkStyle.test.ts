/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { IDEA_LINK_RELATIONS } from './ideaBoardDocument';
import {
  IDEA_LINK_RELATION_META,
  clampWeight,
  formatWeight,
  isTextEntryTarget,
  linkChipText,
  linkEndsName,
  linkTooltip,
  relationPreset,
  relationWord,
  snapWeight,
  weightMagnitude,
  weightStrokeBoost,
  weightTone,
} from './ideaLinkStyle';

const link = {
  source: 'a',
  target: 'b',
  label: '',
  relation: 'none' as const,
  weight: null as number | null,
};
const titles: Record<string, string> = { a: 'Hash map', b: 'Two Sum' };
const titleOf = (id: string) => titles[id] ?? '';

describe('relation presets', () => {
  it('covers every relation and always stamps the relation itself', () => {
    for (const relation of IDEA_LINK_RELATIONS) {
      expect(IDEA_LINK_RELATION_META[relation]).toBeDefined();
      expect(relationPreset(relation).relation).toBe(relation);
    }
  });

  it('maps meanings to styles', () => {
    expect(relationPreset('supports')).toEqual({
      relation: 'supports',
      color: 'mint',
      dash: 'solid',
      marker: 'end',
      animated: false,
    });
    expect(relationPreset('blocks')).toMatchObject({ color: 'rose', dash: 'dashed' });
    expect(relationPreset('leads')).toMatchObject({
      color: 'accent',
      dash: 'dotted',
      animated: true,
    });
    expect(relationPreset('depends')).toMatchObject({ color: 'ink', dash: 'dashed' });
    expect(relationPreset('answers')).toMatchObject({ color: 'sky' });
    // "None" clears the meaning but keeps whatever the user styled.
    expect(relationPreset('none')).toEqual({ relation: 'none' });
  });

  it('returns a fresh object each time', () => {
    const preset = relationPreset('leads');
    preset.color = 'rose';
    expect(relationPreset('leads').color).toBe('accent');
  });

  it('words relations for unlabeled links', () => {
    expect(relationWord('leads')).toBe('leads to');
    expect(relationWord('none')).toBe('');
    expect(linkChipText({ label: '', relation: 'depends' })).toBe('depends on');
    expect(linkChipText({ label: '  calls ', relation: 'depends' })).toBe('calls');
    expect(linkChipText({ label: '', relation: 'none' })).toBe('');
  });
});

describe('weights', () => {
  it('clamps, rounds to 3 dp and clears non-numbers', () => {
    expect(clampWeight(0.12345)).toBe(0.123);
    expect(clampWeight(4)).toBe(1);
    expect(clampWeight(-9)).toBe(-1);
    expect(clampWeight('-0.5')).toBe(-0.5);
    expect(clampWeight('')).toBeNull();
    expect(clampWeight('-')).toBeNull();
    expect(clampWeight(Number.NaN)).toBeNull();
    expect(clampWeight(null)).toBeNull();
    expect(Object.is(clampWeight(-0.0001), 0)).toBe(true);
  });

  it('snaps slider values to the step grid without float noise', () => {
    expect(snapWeight(0.1500000002)).toBe(0.15);
    expect(snapWeight(0.62)).toBe(0.6);
    expect(snapWeight(-0.33)).toBe(-0.35);
    expect(snapWeight(3)).toBe(1);
  });

  it('formats signed values like a correlation badge', () => {
    expect(formatWeight(0.82)).toBe('+0.82');
    expect(formatWeight(-0.644)).toBe('−0.644');
    expect(formatWeight(0.998)).toBe('+0.998');
    expect(formatWeight(0.5)).toBe('+0.50');
    expect(formatWeight(1)).toBe('+1.00');
    expect(formatWeight(-1)).toBe('−1.00');
    expect(formatWeight(0)).toBe('0.00');
  });

  it('tones by sign with a neutral band near zero', () => {
    expect(weightTone(0.82)).toBe('positive');
    expect(weightTone(-0.3)).toBe('negative');
    expect(weightTone(0.04)).toBe('neutral');
    expect(weightTone(-0.04)).toBe('neutral');
    expect(weightTone(0)).toBe('neutral');
  });

  it('scales intensity and stroke boost by magnitude', () => {
    expect(weightMagnitude(null)).toBe(0);
    expect(weightMagnitude(-0.75)).toBe(0.75);
    expect(weightStrokeBoost(null)).toBe(0);
    expect(weightStrokeBoost(1)).toBe(1.5);
    expect(weightStrokeBoost(-0.5)).toBe(0.75);
  });
});

describe('names and tooltips', () => {
  it('names the ends only when titles are known', () => {
    expect(linkEndsName(link)).toBeNull();
    expect(linkEndsName(link, titleOf)).toBe('Hash map → Two Sum');
    expect(linkEndsName({ source: 'a', target: 'zz' }, titleOf)).toBe('Hash map → Untitled card');
  });

  it('builds "Source → Target · label · relation · weight"', () => {
    expect(linkTooltip(link, titleOf)).toBe('Hash map → Two Sum');
    expect(
      linkTooltip({ ...link, label: 'calls', relation: 'supports', weight: -0.644 }, titleOf),
    ).toBe('Hash map → Two Sum · “calls” · supports · −0.644');
    expect(linkTooltip({ ...link, relation: 'leads' })).toBe('Connection · leads to');
  });
});

describe('isTextEntryTarget', () => {
  it('treats text fields as typing and sliders/buttons as not', () => {
    const make = (tag: string, type?: string) => {
      const el = document.createElement(tag);
      if (type) (el as HTMLInputElement).type = type;
      return el;
    };
    expect(isTextEntryTarget(make('input', 'text'))).toBe(true);
    expect(isTextEntryTarget(make('input', 'number'))).toBe(true);
    expect(isTextEntryTarget(make('textarea'))).toBe(true);
    expect(isTextEntryTarget(make('input', 'range'))).toBe(false);
    expect(isTextEntryTarget(make('button'))).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
  });
});
