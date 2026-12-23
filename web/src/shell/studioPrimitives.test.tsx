/**
 * @vitest-environment happy-dom
 */
import { LockIcon } from 'lucide-react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudioToggle } from './studioPrimitives';

describe('StudioToggle accessible name', () => {
  it('names the switch from its rendered label', () => {
    render(<StudioToggle label="Lock board" checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole('switch', { name: 'Lock board' })).toBeTruthy();
  });

  it('names a switch whose label is JSX, and describes it with the hint', () => {
    render(
      <StudioToggle
        label={
          <>
            <LockIcon aria-hidden />
            Follow instructor
          </>
        }
        hint="Candidate viewport tracks yours"
        checked
        onChange={vi.fn()}
      />,
    );
    const sw = screen.getByRole('switch', { name: 'Follow instructor' });
    expect(sw.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Candidate viewport tracks yours').id).toBe(
      sw.getAttribute('aria-describedby'),
    );
  });

  it('omits aria-describedby when there is no hint', () => {
    render(<StudioToggle label="Lock board" checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole('switch').getAttribute('aria-describedby')).toBeNull();
  });
});
