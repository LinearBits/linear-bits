/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { RunHistoryPopover } from './RunHistoryPopover';

const olderShapeOnlyRun: RunHistoryEntry = {
  at: Date.now(),
  status: 'passed',
  caseLabel: 'Suite',
  ms: 420,
  preview: '3/3 passed',
  suite: { passed: 3, total: 3 },
  verdict: 'accepted',
};

describe('RunHistoryPopover', () => {
  it('does not present older shape-only suite rows as accepted passes', () => {
    render(
      <RunHistoryPopover entries={[olderShapeOnlyRun]} shapeOnlyCases onClear={() => undefined} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run history' }));

    const dialog = screen.getByRole('dialog', { name: 'Run history' });
    expect(dialog.textContent).toContain('3/3 returned');
    expect(dialog.textContent).toContain('Ungraded');
    expect(dialog.textContent).not.toContain('Accepted');
    expect(dialog.querySelector('li')?.dataset.status).toBe('ran');
  });
});
