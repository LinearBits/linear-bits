/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDojoGameKeyboard } from '@/surfaces/learning/dojo/ui/useDojoGameKeyboard';
import { PincerGameProvider, usePincerGame } from '../PincerGameProvider';
import { PincerBoard } from './PincerBoard';

function TestPincerGame() {
  const game = usePincerGame();
  useDojoGameKeyboard(game.handleKey);
  return <PincerBoard />;
}

describe('PincerBoard with Curved Action Tab and Stepper', () => {
  it('renders the banner stepper and curved action tab docked onto the active cell', () => {
    render(
      <PincerGameProvider>
        <TestPincerGame />
      </PincerGameProvider>,
    );

    // Banner Stepper
    expect(screen.getByRole('toolbar', { name: 'Step navigation and history' })).toBeTruthy();
    expect(screen.getByLabelText('Step back (ArrowLeft)')).toBeTruthy();
    expect(screen.getByLabelText('Step forward (ArrowRight)')).toBeTruthy();
    expect(screen.getByText('Step')).toBeTruthy();

    // On-cell Curved Action Tab:
    // In tp-01, arr[0]=1, arr[5]=20, target=15 -> sum 21 > 15, so R is too large.
    // Therefore the tab docks on arr[5] with Walk R left (H).
    const walkR = screen.getByRole('button', { name: /Walk R left \(h\)/i });
    expect(walkR).toBeTruthy();
  });

  it('allows clicking the on-cell radial button to move and updates step history', () => {
    render(
      <PincerGameProvider>
        <TestPincerGame />
      </PincerGameProvider>,
    );

    // Initial step is 1
    const prevBtn = screen.getByLabelText('Step back (ArrowLeft)') as HTMLButtonElement;
    expect(prevBtn.disabled).toBe(true);

    // Click recommended walkR button
    const walkR = screen.getByRole('button', { name: /Walk R left \(h\)/i });
    fireEvent.click(walkR);

    // Step back should now be enabled
    expect(prevBtn.disabled).toBe(false);

    // Click undo
    fireEvent.click(prevBtn);
    expect(prevBtn.disabled).toBe(true);
  });

  it('supports ArrowLeft for undo and ArrowRight for redo via keyboard', () => {
    render(
      <PincerGameProvider>
        <TestPincerGame />
      </PincerGameProvider>,
    );

    const prevBtn = screen.getByLabelText('Step back (ArrowLeft)') as HTMLButtonElement;
    const nextBtn = screen.getByLabelText('Step forward (ArrowRight)') as HTMLButtonElement;

    // Press 'h' to move R left
    fireEvent.keyDown(window, { key: 'h' });
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(true);

    // Press ArrowLeft to undo
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Press ArrowRight to redo
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(true);
  });
});
