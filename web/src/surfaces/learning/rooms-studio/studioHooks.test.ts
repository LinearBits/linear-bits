/** @vitest-environment happy-dom */
import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { revealInPanel, useStudioKeys } from './studioHooks';

function boxAt(top: number, height: number): HTMLDivElement {
  const element = document.createElement('div');
  element.getBoundingClientRect = () =>
    ({ top, bottom: top + height, left: 0, right: 200, width: 200, height }) as DOMRect;
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

function panelAt(top: number, height: number, scrollPaddingTop?: string) {
  const panel = boxAt(top, height);
  if (scrollPaddingTop) panel.style.scrollPaddingTop = scrollPaddingTop;
  document.body.append(panel);
  panel.scrollTop = 200;
  return panel;
}

it('reveals a room above the panel just below its top margin', () => {
  const panel = panelAt(100, 400);
  revealInPanel(panel, boxAt(90, 30));
  expect(panel.scrollTop).toBe(200 + 90 - (100 + 16));
});

it('keeps a revealed room clear of the strip the scroll padding keeps covered', () => {
  const panel = panelAt(100, 400, '48px');
  revealInPanel(panel, boxAt(130, 30));
  expect(panel.scrollTop).toBe(200 + 130 - (100 + 48 + 16));
});

it('reveals a room below the panel and leaves a visible room alone', () => {
  const panel = panelAt(100, 400, '48px');
  revealInPanel(panel, boxAt(490, 30));
  expect(panel.scrollTop).toBe(200 + 520 - 500 + 16);

  const settled = panel.scrollTop;
  revealInPanel(panel, boxAt(300, 30));
  expect(panel.scrollTop).toBe(settled);
});

it('leaves the page keys to a native dialog, and to the page behind a modal one', () => {
  const step = vi.fn(() => true);
  renderHook(() => useStudioKeys({ ArrowRight: step }));
  const dialog = document.createElement('dialog');
  const inside = document.createElement('button');
  dialog.append(inside);
  document.body.append(dialog);
  let modal = false;
  const matches = dialog.matches.bind(dialog);
  dialog.matches = (selector: string) => (selector === ':modal' ? modal : matches(selector));

  dialog.setAttribute('open', '');
  expect(fireEvent.keyDown(inside, { key: 'ArrowRight' })).toBe(true);
  expect(step).not.toHaveBeenCalled();
  expect(fireEvent.keyDown(document.body, { key: 'ArrowRight' })).toBe(false);
  expect(step).toHaveBeenCalledTimes(1);

  modal = true;
  expect(fireEvent.keyDown(document.body, { key: 'ArrowRight' })).toBe(true);
  expect(step).toHaveBeenCalledTimes(1);

  dialog.removeAttribute('open');
  expect(fireEvent.keyDown(document.body, { key: 'ArrowRight' })).toBe(false);
  expect(step).toHaveBeenCalledTimes(2);
});
