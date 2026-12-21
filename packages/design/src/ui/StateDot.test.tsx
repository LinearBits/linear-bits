// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StateDot, StatusIcon } from './StateDot';

afterEach(cleanup);

describe('StateDot', () => {
  it('renders a visible label next to a tone-colored dot', () => {
    const { container } = render(<StateDot tone="good" label="Running" />);
    const label = screen.getByText('Running');
    expect(label.className).not.toContain('sr-only');
    const dot = container.querySelector('[aria-hidden="true"] > span:last-child') as HTMLElement;
    expect(dot.className).toContain('bg-good');
    expect(container.querySelector('[data-part="ping"]')).toBeNull();
  });

  it('falls back to a screen-reader-only tone name without a label', () => {
    render(<StateDot tone="bad" />);
    expect(screen.getByText('Error').className).toContain('sr-only');
  });

  it('hides a provided label visually with hideLabel', () => {
    render(<StateDot tone="warn" label="Degraded" hideLabel />);
    expect(screen.getByText('Degraded').className).toContain('sr-only');
  });

  it('adds a motion-safe ping ring with an optional delay', () => {
    const { container } = render(
      <StateDot tone="accent" label="Starting" pulse pulseDelayMs={250} />,
    );
    const ping = container.querySelector('[data-part="ping"]') as HTMLElement;
    expect(ping.className).toContain('motion-safe:animate-ping');
    expect(ping.className).toContain('motion-reduce:hidden');
    expect(ping.className).toContain('bg-accent');
    expect(ping.style.animationDelay).toBe('250ms');
  });
});

describe('StatusIcon', () => {
  it('is decorative by default and tone-colored per status', () => {
    const { container } = render(<StatusIcon status="error" />);
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('class')).toContain('text-[color:var(--bad)]');
    expect(svg.dataset.status).toBe('error');
  });

  it('exposes an image role when labelled', () => {
    render(<StatusIcon status="success" label="Deployed" size={20} />);
    const img = screen.getByRole('img', { name: 'Deployed' });
    expect(img.getAttribute('width')).toBe('20');
    expect(img.getAttribute('class')).toContain('text-[color:var(--good)]');
  });

  it('spins pending only with motion allowed, and can opt out', () => {
    const { container, rerender } = render(<StatusIcon status="pending" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toContain(
      'motion-safe:animate-spin',
    );
    rerender(<StatusIcon status="pending" spinPending={false} />);
    expect(container.querySelector('svg')?.getAttribute('class')).not.toContain('animate-spin');
  });
});
