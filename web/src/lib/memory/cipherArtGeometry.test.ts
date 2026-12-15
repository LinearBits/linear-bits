import { describe, expect, it } from 'vitest';
import { CIPHER_THUMB, clampBox, fitCropToAspect } from './cipherArtGeometry';

const SHEET = [1376, 768] as const;

function aspectOf(r: { width: number; height: number }) {
  return r.width / r.height;
}

describe('fitCropToAspect', () => {
  it('pads a narrow box sideways and a wide box vertically, about the centre', () => {
    const tall = fitCropToAspect([600, 100, 200, 400], ...SHEET);
    expect(tall).toEqual({ left: 434, top: 100, width: 533, height: 400 });
    const wide = fitCropToAspect([100, 300, 800, 200], ...SHEET);
    expect(wide).toEqual({ left: 100, top: 100, width: 800, height: 600 });
  });

  it('never overruns an edge, even when the padded box would', () => {
    for (const box of [
      [0, 0, 100, 500],
      [1300, 700, 200, 100],
      [-50, -50, 300, 300],
      [900, 400, 900, 900],
    ] as const) {
      const r = fitCropToAspect(box, ...SHEET);
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.left + r.width).toBeLessThanOrEqual(SHEET[0]);
      expect(r.top + r.height).toBeLessThanOrEqual(SHEET[1]);
      expect(Math.abs(aspectOf(r) - CIPHER_THUMB.aspect)).toBeLessThan(0.01);
    }
  });

  it('shrinks a box larger than the image in both directions while keeping 4:3', () => {
    const r = fitCropToAspect([0, 0, 3000, 3000], 798, 446);
    expect(r.height).toBe(446);
    expect(r.width).toBe(Math.floor(446 * CIPHER_THUMB.aspect));
    expect(r.left + r.width).toBeLessThanOrEqual(798);
  });

  it('rejects an empty image', () => {
    expect(() => fitCropToAspect([0, 0, 10, 10], 0, 10)).toThrow();
  });
});

describe('clampBox', () => {
  it('keeps an in-bounds box as authored', () => {
    expect(clampBox([10, 20, 300, 200], ...SHEET)).toEqual({
      left: 10,
      top: 20,
      width: 300,
      height: 200,
    });
  });

  it('trims a box that overruns the image by a few pixels', () => {
    expect(clampBox([910, 420, 470, 280], ...SHEET)).toEqual({
      left: 910,
      top: 420,
      width: 466,
      height: 280,
    });
  });
});
