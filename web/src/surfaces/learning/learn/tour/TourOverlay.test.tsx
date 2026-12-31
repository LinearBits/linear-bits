// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TourOverlay } from './TourOverlay';
import { clampSpotlightRect } from './tourPlacement';
import { LEARN_FIRST_RUN_TOUR } from './tourScript';

afterEach(cleanup);

describe('TourOverlay focus', () => {
  it('hands focus back to the control that had it before the tour opened', () => {
    const opener = document.createElement('button');
    opener.textContent = 'Start tour';
    document.body.appendChild(opener);
    opener.focus();

    const step = LEARN_FIRST_RUN_TOUR[0]!;
    const { unmount } = render(
      <TourOverlay
        step={step}
        index={0}
        total={LEARN_FIRST_RUN_TOUR.length}
        rect={null}
        onNext={vi.fn()}
        onBack={vi.fn()}
        onStop={vi.fn()}
      />,
    );
    expect(document.activeElement).not.toBe(opener);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('cycles Tab inside the card from the card itself and from either edge', () => {
    render(
      <TourOverlay
        step={LEARN_FIRST_RUN_TOUR[1]!}
        index={1}
        total={LEARN_FIRST_RUN_TOUR.length}
        rect={null}
        onNext={vi.fn()}
        onBack={vi.fn()}
        onStop={vi.fn()}
      />,
    );
    const card = screen.getByRole('dialog');
    const close = screen.getByRole('button', { name: 'Skip the walkthrough' });
    const buttons = screen.getAllByRole('button');
    const last = buttons[buttons.length - 1]!;
    expect(document.activeElement).toBe(card);

    fireEvent.keyDown(card, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('clamps spotlight rectangles inside the viewport so edge targets never clip offscreen', () => {
    expect(
      clampSpotlightRect({ x: 10, y: 2, width: 44, height: 44 }, { width: 390, height: 844 }),
    ).toEqual({
      x: 3,
      y: 3,
      width: 59,
      height: 51,
    });
  });
});
