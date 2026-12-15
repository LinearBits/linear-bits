// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import { findTourAnchor, TOUR_ANCHORS } from './tourAnchors';

// Inline `display: none` rather than the `hidden` attribute: happy-dom has no UA
// stylesheet, so only a computed `display` reaches `checkVisibility` here.
function anchor(hidden: boolean): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-tour', TOUR_ANCHORS.librarySearch);
  if (hidden) el.style.display = 'none';
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('findTourAnchor', () => {
  it('finds a rendered anchor', () => {
    const el = anchor(false);
    expect(findTourAnchor(TOUR_ANCHORS.librarySearch)).toBe(el);
  });

  it('treats an anchor mounted out of sight as not there yet', () => {
    anchor(true);
    expect(findTourAnchor(TOUR_ANCHORS.librarySearch)).toBeNull();
  });

  it('picks whichever twin is showing', () => {
    anchor(true);
    const shown = anchor(false);
    expect(findTourAnchor(TOUR_ANCHORS.librarySearch)).toBe(shown);
  });

  it('looks past a hidden ancestor too', () => {
    const wrap = document.createElement('section');
    wrap.style.display = 'none';
    const el = document.createElement('div');
    el.setAttribute('data-tour', TOUR_ANCHORS.librarySearch);
    wrap.append(el);
    document.body.append(wrap);
    expect(findTourAnchor(TOUR_ANCHORS.librarySearch)).toBeNull();
  });
});
