/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import {
  PRESENT_BOARD_EVENT,
  buildPresentationSlides,
  frameRect,
  readingOrder,
  requestBoardPresentation,
} from './ideaBoardPresentation';

const size = () => ({ width: 100, height: 80 });

function note(id: string, x: number, y: number, sectionId: string | null = null): IdeaNote {
  return { id, x, y, sectionId, title: `Card ${id}`, kind: 'idea' } as unknown as IdeaNote;
}

function section(id: string, x: number, y: number, title = `Section ${id}`): IdeaSection {
  return {
    id,
    x,
    y,
    width: 400,
    height: 300,
    title,
    label: '',
    description: '',
    collapsed: false,
  } as unknown as IdeaSection;
}

describe('readingOrder', () => {
  it('reads rows top to bottom and left to right inside a row', () => {
    const items = [
      { id: 'c', x: 500, y: 10, width: 100, height: 100 },
      { id: 'a', x: 0, y: 40, width: 100, height: 100 },
      { id: 'd', x: 0, y: 400, width: 100, height: 100 },
      { id: 'b', x: 250, y: 0, width: 100, height: 100 },
    ];
    expect(readingOrder(items).map((item) => item.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('buildPresentationSlides', () => {
  it('presents the overview, then sections in reading order, then cards outside them', () => {
    const slides = buildPresentationSlides(
      {
        sections: [section('late', 0, 600, 'Debrief'), section('first', 0, 0, 'Prepare')],
        notes: [note('1', 20, 60, 'first'), note('2', 20, 660, 'late'), note('3', 900, 900)],
      },
      size,
    );
    expect(slides.map((slide) => slide.title)).toEqual([
      'Overview',
      'Prepare',
      'Debrief',
      'Around the board',
    ]);
    expect(slides[0]).toMatchObject({ kind: 'overview', count: 3 });
    expect(slides[1]).toMatchObject({ id: 'section:first', count: 1, eyebrow: '1 card' });
    expect(slides[3]!.rect).toEqual({ x: 900, y: 900, width: 100, height: 80 });
  });

  it('presents a board without sections card by card', () => {
    const slides = buildPresentationSlides(
      { sections: [], notes: [note('b', 300, 0), note('a', 0, 0)] },
      size,
    );
    expect(slides.map((slide) => slide.id)).toEqual(['overview', 'card:a', 'card:b']);
  });

  it('is one slide (no overview) when there is one thing to show, and none when empty', () => {
    expect(
      buildPresentationSlides({ sections: [], notes: [note('a', 0, 0)] }, size).map((s) => s.kind),
    ).toEqual(['card']);
    expect(buildPresentationSlides({ sections: [], notes: [] }, size)).toEqual([]);
  });

  it('keeps many loose cards on one slide', () => {
    const notes = Array.from({ length: 30 }, (_, index) => note(String(index), index * 120, 0));
    const slides = buildPresentationSlides({ sections: [], notes }, size);
    // One slide already is the whole board, so there is no separate overview.
    expect(slides.map((slide) => slide.kind)).toEqual(['cards']);
  });
});

describe('frameRect', () => {
  it('centres the rectangle and fits it inside the padding', () => {
    const view = frameRect(
      { x: 0, y: 0, width: 800, height: 400 },
      { width: 1000, height: 600 },
      {
        pad: 100,
      },
    );
    expect(view.zoom).toBeCloseTo(1);
    expect(view.x).toBeCloseTo(100);
    expect(view.y).toBeCloseTo(100);
  });

  it('caps the zoom for small slides', () => {
    expect(
      frameRect(
        { x: 0, y: 0, width: 10, height: 10 },
        { width: 1000, height: 600 },
        { maxZoom: 1.5 },
      ).zoom,
    ).toBe(1.5);
  });
});

describe('requestBoardPresentation', () => {
  it('asks the board to present from a slide', () => {
    const listener = vi.fn();
    window.addEventListener(PRESENT_BOARD_EVENT, listener);
    requestBoardPresentation('section:a');
    window.removeEventListener(PRESENT_BOARD_EVENT, listener);
    expect((listener.mock.calls[0]![0] as CustomEvent).detail).toEqual({ from: 'section:a' });
  });
});
