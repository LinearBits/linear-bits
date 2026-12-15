/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VizFitBox } from './vizFit';

function Board({ label }: { label: string }) {
  return <div className="board-area">{label}</div>;
}

function Broken(): never {
  throw new Error('frame failed to render');
}

describe('VizFitBox footprint', () => {
  it('renders every run frame in a hidden layer outside the live board', () => {
    const { container } = render(
      <VizFitBox
        footprint={{
          key: 'run',
          frames: [<Board key={0} label="frame 0" />, <Board key={1} label="frame 1" />],
        }}
      >
        <Board label="live" />
      </VizFitBox>,
    );

    const layer = container.querySelector<HTMLElement>('.viz-fit-box__footprint');
    expect(layer?.getAttribute('aria-hidden')).toBe('true');
    expect(layer?.style.visibility).toBe('hidden');
    // Same wrapper chain as the live board, so the same board CSS applies.
    expect(
      layer?.querySelectorAll('.viz-fit-box__content > .flip-frame > .board-area'),
    ).toHaveLength(2);
    expect(screen.getByText('live').closest('.viz-fit-box__footprint')).toBeNull();
  });

  it('keeps the live board when a measured frame throws', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { container } = render(
        <VizFitBox footprint={{ key: 'run', frames: [<Broken key={0} />] }}>
          <Board label="live" />
        </VizFitBox>,
      );
      expect(screen.getByText('live')).toBeTruthy();
      expect(container.querySelector('.viz-fit-box__footprint')?.childElementCount).toBe(0);
    } finally {
      quiet.mockRestore();
    }
  });

  it('renders no hidden frames without a footprint', () => {
    const { container } = render(
      <VizFitBox>
        <Board label="live" />
      </VizFitBox>,
    );
    expect(container.querySelector('.viz-fit-box__footprint')?.childElementCount).toBe(0);
  });
});
