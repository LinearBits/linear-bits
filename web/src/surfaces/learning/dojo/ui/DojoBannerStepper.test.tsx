/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DojoBannerStepper } from './DojoBannerStepper';

describe('DojoBannerStepper', () => {
  it('renders step counter and handles undo / redo clicks', () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onRestart = vi.fn();

    render(
      <DojoBannerStepper
        currentStep={3}
        totalSteps={6}
        canUndo={true}
        canRedo={true}
        onUndo={onUndo}
        onRedo={onRedo}
        onRestart={onRestart}
      />,
    );

    expect(screen.getByText('Step')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('/6')).toBeTruthy();

    const prev = screen.getByLabelText('Step back (ArrowLeft)');
    const next = screen.getByLabelText('Step forward (ArrowRight)');
    const restart = screen.getByLabelText('Reset level (R)');

    fireEvent.click(prev);
    expect(onUndo).toHaveBeenCalledOnce();

    fireEvent.click(next);
    expect(onRedo).toHaveBeenCalledOnce();

    fireEvent.click(restart);
    expect(onRestart).toHaveBeenCalledOnce();
  });

  it('does not keep focus after a mouse click, so the next Enter is the game’s', () => {
    const onUndo = vi.fn();
    render(<DojoBannerStepper currentStep={2} canUndo onUndo={onUndo} />);
    const prev = screen.getByLabelText('Step back (ArrowLeft)');
    prev.focus();
    fireEvent.click(prev, { detail: 1 });
    expect(onUndo).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(prev);
  });

  it('renders discrete step dots when steps array is provided', () => {
    const onSelectStep = vi.fn();
    const steps = [
      { id: 'op-1', label: 'set 5, 10', completed: true },
      { id: 'op-2', label: 'get 5', active: true },
      { id: 'op-3', label: 'del 5' },
    ];

    render(<DojoBannerStepper currentStep={2} steps={steps} onSelectStep={onSelectStep} />);

    const dots = screen.getByRole('tablist', { name: 'Step phases' });
    expect(dots.querySelectorAll('button')).toHaveLength(3);

    fireEvent.click(screen.getByTitle('set 5, 10'));
    expect(onSelectStep).toHaveBeenCalledWith(0);
  });
});
