/** @vitest-environment happy-dom */
import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStepGallery } from './useStepGallery';

function Gallery({ total, onUserIndex }: { total: number; onUserIndex: (next: number) => void }) {
  const { rootRef, rangeLabel } = useStepGallery(total, onUserIndex);
  return (
    <section ref={rootRef} tabIndex={0} aria-label="Gallery">
      {rangeLabel}
    </section>
  );
}

describe('useStepGallery', () => {
  it('reports each keyboard step once, even under StrictMode', () => {
    const onUserIndex = vi.fn();
    render(
      <StrictMode>
        <Gallery total={3} onUserIndex={onUserIndex} />
      </StrictMode>,
    );
    const gallery = screen.getByRole('region', { name: 'Gallery' });

    act(() => {
      fireEvent.keyDown(gallery, { key: 'ArrowRight' });
    });
    expect(gallery.textContent).toBe('2 / 3');
    expect(onUserIndex).toHaveBeenCalledTimes(1);
    expect(onUserIndex).toHaveBeenLastCalledWith(1);

    act(() => {
      fireEvent.keyDown(gallery, { key: 'End' });
      fireEvent.keyDown(gallery, { key: 'End' });
    });
    expect(gallery.textContent).toBe('3 / 3');
    expect(onUserIndex).toHaveBeenCalledTimes(2);
    expect(onUserIndex).toHaveBeenLastCalledWith(2);
  });
});
