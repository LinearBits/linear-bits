/** @vitest-environment happy-dom */
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { IdeaBoardPresenter } from './IdeaBoardPresenter';
import type { PresentationSlide } from './ideaBoardPresentation';

const slide = (id: string, title: string, kind: PresentationSlide['kind'] = 'section') =>
  ({
    id,
    title,
    eyebrow: '2 cards',
    kind,
    rect: { x: 100, y: 50, width: 200, height: 100 },
    count: 2,
  }) satisfies PresentationSlide;

const SLIDES = [
  slide('overview', 'Overview', 'overview'),
  slide('a', 'Prepare'),
  slide('b', 'Debrief'),
];

function renderPresenter(index = 1, extra: Partial<Parameters<typeof IdeaBoardPresenter>[0]> = {}) {
  const onIndex = vi.fn();
  const onExit = vi.fn();
  const utils = render(
    <IdeaBoardPresenter
      slides={SLIDES}
      index={index}
      onIndex={onIndex}
      onExit={onExit}
      viewport={{ x: 10, y: 20, zoom: 2 }}
      stageRef={createRef<HTMLDivElement>()}
      {...extra}
    />,
  );
  return { ...utils, onIndex, onExit };
}

afterEach(cleanup);

describe('IdeaBoardPresenter', () => {
  it('captions the slide and spotlights it in screen space', () => {
    const { container } = renderPresenter();
    expect(screen.getByText('Prepare', { selector: 'strong' })).toBeTruthy();
    const spot = container.querySelector<HTMLElement>('.idea-present__spot')!;
    // rect × zoom + viewport offset, with a 14px margin.
    expect(spot.style.left).toBe('196px');
    expect(spot.style.top).toBe('106px');
    expect(spot.style.width).toBe('428px');
  });

  it('steps with the keyboard and ends on Escape', () => {
    const { onIndex, onExit } = renderPresenter();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onIndex).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(onIndex).toHaveBeenLastCalledWith(0);
    // A number waits for Enter.
    onIndex.mockClear();
    fireEvent.keyDown(window, { key: '3' });
    expect(onIndex).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Go to slide 3');
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onIndex).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(window, { key: 'Home' });
    expect(onIndex).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('leaves Space to a focused button, keys to tool cards, and blanks the screen with B', () => {
    const { onIndex, container } = renderPresenter();
    const next = screen.getByRole('button', { name: 'Next slide' });
    next.focus();
    fireEvent.keyDown(next, { key: ' ' });
    expect(onIndex).not.toHaveBeenCalled();

    const tool = document.createElement('div');
    tool.className = 'idea-tool';
    const vote = document.createElement('button');
    tool.append(vote);
    document.body.append(tool);
    fireEvent.keyDown(vote, { key: '3' });
    expect(onIndex).not.toHaveBeenCalled();
    tool.remove();

    fireEvent.keyDown(window, { key: 'b' });
    expect(container.querySelector('.idea-present__blackout')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('.idea-present__blackout')).toBeNull();
  });

  it('announces each slide and moves focus to the presenter', () => {
    renderPresenter();
    expect(screen.getByText('Slide 2 of 3: Prepare')).toBeTruthy();
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Slide 2 of 3/);
  });

  it('keeps its keys away from the board behind it', () => {
    renderPresenter();
    const behind = vi.fn();
    window.addEventListener('keydown', behind);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'q' });
    window.removeEventListener('keydown', behind);
    expect(behind).toHaveBeenCalledOnce();
  });

  it('jumps from the slide list and toggles the laser', () => {
    const { onIndex, container } = renderPresenter();
    fireEvent.click(screen.getByRole('button', { name: /All slides$/ }));
    const list = screen.getByRole('list', { name: 'Slides' });
    // The list opens on the current slide.
    expect(document.activeElement?.getAttribute('aria-current')).toBe('step');
    fireEvent.click(within(list).getByRole('button', { name: /Debrief/ }));
    expect(onIndex).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Laser pointer' }));
    expect(container.querySelector('.idea-present__laser')).toBeTruthy();
  });

  it('has no spotlight on the overview and disables stepping past the ends', () => {
    const { container } = renderPresenter(0);
    expect(container.querySelector('.idea-present__spot')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Previous slide' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('opens the overview grid with O and jumps from it', () => {
    const { onIndex } = renderPresenter();
    fireEvent.keyDown(window, { key: 'o' });
    const grid = screen.getByRole('dialog', { name: 'All slides' });
    expect(document.activeElement?.getAttribute('aria-current')).toBe('step');
    fireEvent.click(within(grid).getByRole('button', { name: 'Slide 3: Debrief' }));
    expect(onIndex).toHaveBeenLastCalledWith(2);
    expect(screen.queryByRole('dialog', { name: 'All slides' })).toBeNull();

    fireEvent.keyDown(window, { key: 'o' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'All slides' })).toBeNull();
  });

  it('zooms into a clicked card and comes back on Escape before ending', () => {
    const stage = document.createElement('div');
    const card = document.createElement('div');
    card.dataset.noteId = 'n1';
    const body = document.createElement('p');
    card.append(body);
    stage.append(card);
    document.body.append(stage);
    const stageRef = { current: stage };
    const onZoom = vi.fn();
    const { onExit, rerender } = renderPresenter(1, { stageRef, onZoom });
    fireEvent.pointerDown(body, { clientX: 10, clientY: 10 });
    fireEvent.click(body, { clientX: 11, clientY: 10 });
    expect(onZoom).toHaveBeenLastCalledWith('n1');
    // A drag is a pan, not a zoom.
    onZoom.mockClear();
    fireEvent.pointerDown(body, { clientX: 10, clientY: 10 });
    fireEvent.click(body, { clientX: 80, clientY: 10 });
    expect(onZoom).not.toHaveBeenCalled();

    rerender(
      <IdeaBoardPresenter
        slides={SLIDES}
        index={1}
        onIndex={vi.fn()}
        onExit={onExit}
        viewport={{ x: 0, y: 0, zoom: 1 }}
        stageRef={stageRef}
        onZoom={onZoom}
        zoomed="n1"
      />,
    );
    expect(screen.getByRole('button', { name: /Back to the slide/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onZoom).toHaveBeenLastCalledWith(null);
    expect(onExit).not.toHaveBeenCalled();
    stage.remove();
  });

  it('reports blanking to the show and docks presenter view when pop-ups are blocked', () => {
    const onBlank = vi.fn();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderPresenter(1, {
      onBlank,
      slides: [SLIDES[0]!, { ...SLIDES[1]!, notes: 'Mention the deadline' }, SLIDES[2]!],
    });
    fireEvent.keyDown(window, { key: 'b' });
    expect(onBlank).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(window, { key: 'x' });
    expect(onBlank).toHaveBeenLastCalledWith(false);

    fireEvent.keyDown(window, { key: 'p' });
    const view = screen.getByRole('region', { name: 'Presenter view' });
    expect(view.textContent).toContain('Mention the deadline');
    expect(view.textContent).toContain('Debrief');
    open.mockRestore();
  });
});
