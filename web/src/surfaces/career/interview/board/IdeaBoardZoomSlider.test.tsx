/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IdeaBoardZoomSlider, ZOOM_STEP, sliderToZoom, zoomToSlider } from './IdeaBoardZoomSlider';

function setup(zoom = 1) {
  const props = { zoom, min: 0.2, max: 1.8, onZoom: vi.fn(), onFit: vi.fn(), onReset: vi.fn() };
  render(<IdeaBoardZoomSlider {...props} />);
  return props;
}

describe('zoom scale', () => {
  it('maps zoom onto a log slider and back', () => {
    expect(zoomToSlider(0.2, 0.2, 1.8)).toBe(0);
    expect(zoomToSlider(1.8, 0.2, 1.8)).toBe(100);
    // The geometric middle sits at the slider middle.
    expect(zoomToSlider(0.6, 0.2, 1.8)).toBe(50);
    expect(sliderToZoom(0, 0.2, 1.8)).toBeCloseTo(0.2);
    expect(sliderToZoom(100, 0.2, 1.8)).toBeCloseTo(1.8);
    for (const zoom of [0.25, 0.5, 1, 1.5])
      expect(sliderToZoom(zoomToSlider(zoom, 0.2, 1.8), 0.2, 1.8)).toBeCloseTo(zoom, 1);
    expect(zoomToSlider(9, 0.2, 1.8)).toBe(100);
    expect(zoomToSlider(1, 1, 1)).toBe(0);
  });
});

describe('IdeaBoardZoomSlider', () => {
  it('steps zoom with − and +, clamped to the range', () => {
    const props = setup(1);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(props.onZoom).toHaveBeenLastCalledWith(ZOOM_STEP);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(props.onZoom).toHaveBeenLastCalledWith(1 / ZOOM_STEP);
  });

  it('disables the buttons at the ends of the range', () => {
    setup(1.8);
    expect((screen.getByRole('button', { name: 'Zoom in' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('drives zoom from the slider and reports the percentage', () => {
    const props = setup(1.2);
    const slider = screen.getByRole('slider', { name: 'Zoom level' }) as HTMLInputElement;
    expect(slider.getAttribute('aria-valuetext')).toBe('120%');
    expect(slider.value).toBe(String(zoomToSlider(1.2, 0.2, 1.8)));
    fireEvent.change(slider, { target: { value: '100' } });
    expect(props.onZoom).toHaveBeenLastCalledWith(1.8);
    fireEvent.change(slider, { target: { value: '0' } });
    expect(props.onZoom).toHaveBeenLastCalledWith(0.2);
  });

  it('resets to 100% from the readout and fits from the fit button', () => {
    const props = setup(0.42);
    const readout = screen.getByRole('button', { name: /Zoom 42%/ });
    expect(readout.textContent).toBe('42%');
    fireEvent.click(readout);
    expect(props.onReset).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fit board to screen' }));
    expect(props.onFit).toHaveBeenCalledTimes(1);
  });

  it('keeps pointer presses away from the canvas underneath', () => {
    const onCanvas = vi.fn();
    render(
      <div onPointerDown={onCanvas}>
        <IdeaBoardZoomSlider
          zoom={1}
          min={0.2}
          max={1.8}
          onZoom={vi.fn()}
          onFit={vi.fn()}
          onReset={vi.fn()}
        />
      </div>,
    );
    fireEvent.pointerDown(screen.getByRole('group', { name: 'Zoom' }));
    expect(onCanvas).not.toHaveBeenCalled();
  });
});
