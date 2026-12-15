/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ButtonBlock } from './InteractiveBlocks';
import type { Block } from '../types';

afterEach(cleanup);

const button = (props: Record<string, unknown>) =>
  ({ id: 'b1', type: 'button', content: '', props }) as Block;

describe('button block', () => {
  it('lets the label be cleared and is not an input nested in a <button>', () => {
    const onUpdate = vi.fn();
    render(<ButtonBlock block={button({ label: '' })} onUpdate={onUpdate} />);
    const label = screen.getByLabelText('Button label') as HTMLInputElement;
    expect(label.value).toBe('');
    expect(label.closest('button')).toBeNull();
    fireEvent.change(label, { target: { value: 'Go' } });
    expect(onUpdate).toHaveBeenLastCalledWith({ props: { label: 'Go' } });
  });

  it('stores a link and opens it only when it is a safe absolute URL', () => {
    const onUpdate = vi.fn();
    const { rerender } = render(
      <ButtonBlock block={button({ label: 'Go' })} onUpdate={onUpdate} />,
    );
    fireEvent.change(screen.getByLabelText('Button link'), { target: { value: 'example.com' } });
    expect(onUpdate).toHaveBeenLastCalledWith({ props: { label: 'Go', href: 'example.com' } });

    rerender(
      <ButtonBlock block={button({ label: 'Go', href: 'example.com' })} onUpdate={onUpdate} />,
    );
    expect(screen.getByRole('link', { name: 'Open link' }).getAttribute('href')).toBe(
      'https://example.com/',
    );
    rerender(
      <ButtonBlock
        block={button({ label: 'Go', href: 'javascript:alert(1)' })}
        onUpdate={onUpdate}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});
