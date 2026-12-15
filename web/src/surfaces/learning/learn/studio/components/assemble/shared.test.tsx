/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BlanksMode, OrderBoard } from './shared';

const studio = vi.hoisted(() => ({
  reference: 'if a {\n  return false\n}\nreturn false',
  pieces: [
    { id: 'p1', code: 'return false', role: 'return' as const },
    { id: 'p2', code: 'return false', role: 'return' as const },
  ],
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    reference: studio.reference,
    active: 0,
    code: { lang: 'go' },
  }),
  useCodeStudioPhase: () => ({
    pieces: studio.pieces,
    reassembleKey: 0,
    onReassembleComplete: vi.fn(),
  }),
}));

describe('assemble shared duplicate-code pieces', () => {
  it('accepts placing either identical-code piece into a blank slot without marking it wrong', () => {
    const { container } = render(<BlanksMode />);
    const trayButtons = screen.getAllByRole('button', { name: /return false/i });
    // Click whichever chip is at the end of the tray; even if its id is `p2` for slot 0 (`p1`),
    // matching `.code` must fill slot 0 cleanly instead of flashing wrong.
    fireEvent.click(trayButtons[trayButtons.length - 1]!);

    expect(container.querySelector('.assemble-blank-slot--wrong')).toBeNull();
    expect(container.querySelectorAll('.assemble-blank-slot--filled')).toHaveLength(1);
  });

  it('marks OrderBoard solved when identical-code pieces occupy swapped positions', () => {
    const onSolved = vi.fn();
    const byId = new Map(studio.pieces.map((p) => [p.id, p]));
    render(
      <OrderBoard
        correctIds={['p1', 'p2']}
        byId={byId}
        resetSig="dup-sig"
        onSolved={onSolved}
        renderRow={(id) => <span>{byId.get(id)?.code}</span>}
      />,
    );
    expect(onSolved).toHaveBeenCalledTimes(1);
  });
});
