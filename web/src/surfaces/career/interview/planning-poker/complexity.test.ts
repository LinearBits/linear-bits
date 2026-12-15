import { describe, expect, it } from 'vitest';
import { COMPLEXITY_STYLE, bandForFace, type ComplexityBand } from './complexity';

describe('bandForFace', () => {
  it('maps numeric Fibonacci faces to rising bands', () => {
    expect(bandForFace('0')).toBe('trivial');
    expect(bandForFace('1')).toBe('trivial');
    expect(bandForFace('½')).toBe('trivial'); // 0.5
    expect(bandForFace('2')).toBe('easy');
    expect(bandForFace('3')).toBe('easy');
    expect(bandForFace('5')).toBe('moderate');
    expect(bandForFace('8')).toBe('complex');
    expect(bandForFace('13')).toBe('hard');
    expect(bandForFace('20')).toBe('huge');
    expect(bandForFace('21')).toBe('huge');
    expect(bandForFace('100')).toBe('huge');
  });

  it('maps special faces', () => {
    expect(bandForFace('?')).toBe('unknown');
    expect(bandForFace('☕')).toBe('pause');
    expect(bandForFace('∞')).toBe('huge');
  });

  it('maps T-shirt sizes', () => {
    expect(bandForFace('XS')).toBe('trivial');
    expect(bandForFace('S')).toBe('easy');
    expect(bandForFace('M')).toBe('moderate');
    expect(bandForFace('L')).toBe('complex');
    expect(bandForFace('XL')).toBe('hard');
    expect(bandForFace('XXL')).toBe('huge');
  });

  it('falls back to unknown for unrecognised non-numeric faces', () => {
    expect(bandForFace('???')).toBe('unknown');
    expect(bandForFace('abc')).toBe('unknown');
  });
});

describe('COMPLEXITY_STYLE', () => {
  it('has a full style entry for every band', () => {
    const bands: ComplexityBand[] = [
      'trivial',
      'easy',
      'moderate',
      'complex',
      'hard',
      'huge',
      'unknown',
      'pause',
    ];
    for (const b of bands) {
      const s = COMPLEXITY_STYLE[b];
      expect(s.color).toMatch(/^#|rgb/);
      expect(s.dot).toBeTruthy();
      expect(s.callout).toBeTruthy();
      expect(s.text).toBeTruthy();
    }
  });
});
