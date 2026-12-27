/** @vitest-environment happy-dom */
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyReadyReason, ReasonPicks } from './ReasonPicks';
import * as ready from './readyReasons';

afterEach(cleanup);

const REASONS = ['Granted to the wrong account.', 'The person asked us to remove it.'] as const;

describe('applyReadyReason', () => {
  it('fills an empty field and swaps one ready reason for another', () => {
    expect(applyReadyReason('  ', REASONS[0], REASONS, 500)).toBe(REASONS[0]);
    expect(applyReadyReason(REASONS[0], REASONS[1], REASONS, 500)).toBe(REASONS[1]);
  });

  it('keeps what the operator typed', () => {
    expect(applyReadyReason('Ticket FB-12', REASONS[0], REASONS, 500)).toBe(
      'Ticket FB-12. Granted to the wrong account.',
    );
    const both = 'Ticket FB-12. Granted to the wrong account.';
    expect(applyReadyReason(both, REASONS[0], REASONS, 500)).toBe(both);
  });

  it('never drops typed words to make a ready reason fit', () => {
    expect(applyReadyReason('Ticket FB-12', REASONS[0], REASONS, 20)).toBe('Ticket FB-12');
  });
});

describe('ReasonPicks', () => {
  it('only fills the field, and never submits the form around it', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    function Form() {
      const [value, setValue] = useState('');
      return (
        <form onSubmit={onSubmit}>
          <input aria-label="Reason" value={value} onChange={(e) => setValue(e.target.value)} />
          <ReasonPicks reasons={REASONS} value={value} onPick={setValue} />
        </form>
      );
    }
    render(<Form />);
    const pick = screen.getByRole('button', { name: REASONS[1] });
    fireEvent.click(pick);
    expect(screen.getByLabelText<HTMLInputElement>('Reason').value).toBe(REASONS[1]);
    expect(pick.getAttribute('aria-pressed')).toBe('true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ships distinct reasons that fit the shortest audited field', () => {
    for (const [name, reasons] of Object.entries(ready)) {
      expect(new Set(reasons).size, name).toBe(reasons.length);
      for (const reason of reasons) {
        expect(reason.length, reason).toBeGreaterThan(3);
        expect(reason.length, reason).toBeLessThanOrEqual(200);
      }
    }
  });
});
