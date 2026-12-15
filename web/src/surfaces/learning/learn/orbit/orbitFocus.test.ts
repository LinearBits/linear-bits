// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { orbitShellFromTarget } from './orbitFocus';
import { placeOrbitPop } from './useOrbitPopover';

describe('orbitShellFromTarget', () => {
  it('reads the nearest data-shell and ignores anything else', () => {
    const button = document.createElement('button');
    button.setAttribute('data-shell', 'over-the-top');
    const inner = document.createElement('span');
    button.append(inner);
    expect(orbitShellFromTarget(inner)).toBe('over-the-top');
    expect(orbitShellFromTarget(document.createElement('div'))).toBeNull();
    expect(orbitShellFromTarget(null)).toBeNull();
  });
});

describe('placeOrbitPop', () => {
  it('opens below when there is room, and above when the floor is tight', () => {
    const below = placeOrbitPop({
      top: 40,
      left: 800,
      width: 32,
      height: 32,
      right: 832,
      bottom: 72,
      x: 800,
      y: 40,
      toJSON() {
        return this;
      },
    } as DOMRect);
    expect(below.placement).toBe('below');
    expect(below.style.top).toBe(82);

    const above = placeOrbitPop({
      top: 700,
      left: 800,
      width: 32,
      height: 32,
      right: 832,
      bottom: 732,
      x: 800,
      y: 700,
      toJSON() {
        return this;
      },
    } as DOMRect);
    expect(above.placement).toBe('above');
    expect(above.style.bottom).toBe((window.innerHeight || 768) - 700 + 10);
  });
});
