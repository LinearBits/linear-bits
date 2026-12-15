/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { createScrollMovementGuard } from './scrollDidMove';

function scrollFrom(target: EventTarget) {
  const event = new Event('scroll');
  Object.defineProperty(event, 'target', { value: target });
  return event;
}

describe('createScrollMovementGuard', () => {
  it('ignores a document scroll that leaves the viewport where it was', () => {
    const moved = createScrollMovementGuard();
    expect(moved(scrollFrom(document))).toBe(false);
    expect(moved(scrollFrom(document.documentElement))).toBe(false);
  });

  it('reports a viewport scroll once the offset changes', () => {
    const moved = createScrollMovementGuard();
    const previous = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 48 });
    try {
      expect(moved(scrollFrom(document))).toBe(true);
    } finally {
      if (previous) Object.defineProperty(window, 'scrollY', previous);
      else Reflect.deleteProperty(window, 'scrollY');
    }
  });

  it('closes on the first move of a scrollport that held the trigger', () => {
    const scroller = document.createElement('div');
    const trigger = document.createElement('button');
    scroller.append(trigger);
    document.body.append(scroller);
    let top = 4;
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 400 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 100 });
    const moved = createScrollMovementGuard([trigger]);
    scroller.scrollTop = 36;
    expect(moved(scrollFrom(scroller))).toBe(true);
    scroller.remove();
  });

  it('records an element scroller before treating its next move as real', () => {
    const scroller = document.createElement('div');
    let top = 0;
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
    const moved = createScrollMovementGuard();
    expect(moved(scrollFrom(scroller))).toBe(false);
    scroller.scrollTop = 20;
    expect(moved(scrollFrom(scroller))).toBe(true);
    expect(moved(scrollFrom(scroller))).toBe(false);
  });
});
