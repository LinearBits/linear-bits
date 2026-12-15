/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SoloFallbackBanner } from './SoloFallbackBanner';

describe('SoloFallbackBanner', () => {
  it('offers an explicit retry when the transport owner provides one', () => {
    const retry = vi.fn();
    render(<SoloFallbackBanner message="Sync is offline" onDismiss={() => {}} onRetry={retry} />);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('is announced to assistive tech', () => {
    render(<SoloFallbackBanner message="Edits are not saving" onDismiss={() => {}} />);
    expect(screen.getByRole('alert').textContent).toContain('Edits are not saving');
  });
});
