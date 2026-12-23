// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { CrossfadeIcon } from './CrossfadeIcon';

afterEach(cleanup);

const layer = (c: HTMLElement, which: 'a' | 'b') =>
  c.querySelector(`[data-icon="${which}"]`) as HTMLElement;

describe('CrossfadeIcon', () => {
  it('shows icon a by default and stacks both in a fixed box', () => {
    const { container } = render(<CrossfadeIcon a={CopyIcon} b={CheckIcon} size={20} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.style.width).toBe('20px');
    expect(root.style.height).toBe('20px');
    expect(layer(container, 'a').dataset.state).toBe('visible');
    expect(layer(container, 'a').className).toContain('opacity-100');
    expect(layer(container, 'b').dataset.state).toBe('hidden');
    expect(layer(container, 'b').className).toContain('opacity-0');
    expect(layer(container, 'b').className).toContain('scale-50');
    // lucide components receive the box size
    expect(layer(container, 'a').querySelector('svg')?.getAttribute('width')).toBe('20');
  });

  it('swaps with the boolean active and with show, show taking precedence', () => {
    const { container, rerender } = render(<CrossfadeIcon a={CopyIcon} b={CheckIcon} active />);
    expect(layer(container, 'b').dataset.state).toBe('visible');
    rerender(<CrossfadeIcon a={CopyIcon} b={CheckIcon} active show="a" />);
    expect(layer(container, 'a').dataset.state).toBe('visible');
    expect(layer(container, 'b').dataset.state).toBe('hidden');
  });

  it('gates transitions behind motion-safe and accepts element icons', () => {
    const { container } = render(
      <CrossfadeIcon a={<span data-testid="ea">A</span>} b={<span>B</span>} show="b" />,
    );
    expect(screen.getByTestId('ea')).toBeTruthy();
    expect(layer(container, 'a').className).toContain('motion-safe:transition-[opacity,scale]');
    expect(layer(container, 'a').className).toContain('motion-reduce:transition-none');
  });

  it('becomes an image when labelled', () => {
    render(<CrossfadeIcon a={CopyIcon} b={CheckIcon} label="Copied" active />);
    expect(screen.getByRole('img', { name: 'Copied' })).toBeTruthy();
  });
});
