import { describe, expect, it } from 'vitest';
import { hashString, layoutOrbit, shellRadius } from './orbitGeometry';

const electrons = (shell: number, n: number, prefix = 'p') =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, shell }));

describe('layoutOrbit', () => {
  it('spaces rings outward from the nucleus without leaving the stage', () => {
    const layout = layoutOrbit({ size: 240, shells: 4, electrons: [] });
    expect(layout.rings).toHaveLength(4);
    const radii = layout.rings.map((ring) => ring.radius);
    expect(radii[0]).toBeGreaterThan(layout.nucleusRadius);
    for (let i = 1; i < radii.length; i += 1) expect(radii[i]).toBeGreaterThan(radii[i - 1]!);
    expect(radii[3]).toBeLessThan(120);
    expect(shellRadius(0, 1, 240, 20, 22)).toBeGreaterThan(20);
  });

  it('places every electron on its shell radius', () => {
    const layout = layoutOrbit({
      size: 240,
      shells: 4,
      electrons: [...electrons(0, 3), ...electrons(3, 5, 'q')],
    });
    expect(layout.electrons).toHaveLength(8);
    for (const electron of layout.electrons) {
      const radius = layout.rings[electron.shell]!.radius;
      const distance = Math.hypot(electron.x - layout.center, electron.y - layout.center);
      expect(Math.abs(distance - radius)).toBeLessThan(1e-6);
    }
  });

  it('spreads a shell evenly and drops the rest into overflow', () => {
    const layout = layoutOrbit({
      size: 240,
      shells: 4,
      electrons: electrons(1, 15),
      maxPerShell: 6,
    });
    const shown = layout.electrons.filter((electron) => electron.shell === 1);
    expect(shown).toHaveLength(6);
    expect(layout.overflow[1]).toBe(9);
    const angles = shown.map((electron) => electron.angle).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i += 1) {
      expect(Math.abs(angles[i]! - angles[i - 1]! - (Math.PI * 2) / 6)).toBeLessThan(1e-6);
    }
  });

  it('keeps a person in the same relative spot regardless of arrival order', () => {
    const forward = layoutOrbit({ size: 240, shells: 4, electrons: electrons(2, 4) });
    const reversed = layoutOrbit({
      size: 240,
      shells: 4,
      electrons: [...electrons(2, 4)].reverse(),
    });
    expect(reversed.electrons).toEqual(forward.electrons);
  });

  it('ignores electrons on unknown shells and survives a zero-size stage', () => {
    const layout = layoutOrbit({ size: 0, shells: 4, electrons: [{ id: 'x', shell: 9 }] });
    expect(layout.electrons).toEqual([]);
    expect(layout.rings).toHaveLength(4);
  });

  it('hashes deterministically', () => {
    expect(hashString('ada')).toBe(hashString('ada'));
    expect(hashString('ada')).not.toBe(hashString('bob'));
  });
});
