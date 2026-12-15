/**
 * @vitest-environment happy-dom
 */
import type { KeyboardEvent } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { rovingKeyDown } from './rovingFocus';

function mount(): { container: HTMLElement; items: HTMLButtonElement[] } {
  const container = document.createElement('div');
  container.tabIndex = 0;
  const items = ['a', 'b', 'c'].map((id) => {
    const button = document.createElement('button');
    button.setAttribute('role', 'tab');
    button.id = id;
    container.append(button);
    return button;
  });
  document.body.append(container);
  return { container, items };
}

function press(container: HTMLElement, key: string): void {
  const event = {
    key,
    currentTarget: container,
    preventDefault: () => {},
    stopPropagation: () => {},
  } as unknown as KeyboardEvent<HTMLElement>;
  rovingKeyDown(event, '[role="tab"]', { activate: false });
}

describe('rovingKeyDown', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('enters at the first item when focus is on the container, not the second', () => {
    const { container, items } = mount();
    container.focus();
    press(container, 'ArrowRight');
    expect(document.activeElement).toBe(items[0]);
  });

  it('enters at the last item when moving backwards from the container', () => {
    const { container, items } = mount();
    container.focus();
    press(container, 'ArrowLeft');
    expect(document.activeElement).toBe(items[2]);
  });

  it('wraps between items', () => {
    const { container, items } = mount();
    items[2]!.focus();
    press(container, 'ArrowRight');
    expect(document.activeElement).toBe(items[0]);
  });
});
