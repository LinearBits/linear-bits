/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BigOPanelBody } from './BigOPanelBody';

vi.mock('@/surfaces/collaboration/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/surfaces/collaboration/canvas')>();
  return {
    ...actual,
    useCanvasStatic: () => ({
      item: { id: 'two-sum' },
      plugin: {
        inputs: [
          { id: 'small', label: 'Small' },
          { id: 'large', label: 'Large' },
          { id: 'broken', label: 'Broken' },
        ],
      },
      inputId: 'small',
      // The active sample is counted; the rest are still deferred.
      // A thrown recorder is stored as null, which is not zero steps.
      inputFrameCounts: new Map<string, number | null>([
        ['small', 4],
        ['broken', null],
      ]),
    }),
  };
});

describe('BigOPanelBody', () => {
  it('does not show deferred samples as zero steps', () => {
    render(<BigOPanelBody />);
    expect(screen.getByText('Small').parentElement?.textContent).toContain('4');
    expect(screen.getByText('Large').parentElement?.textContent).toContain('…');
    expect(screen.getByText('Large').parentElement?.textContent).not.toContain('0');
    expect(screen.getByText('Broken').parentElement?.textContent).toContain('—');
    expect(screen.getByText('Broken').parentElement?.textContent).not.toContain('0');
  });
});
