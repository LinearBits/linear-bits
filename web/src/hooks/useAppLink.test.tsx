/** @vitest-environment happy-dom */
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAppLink } from './useAppLink';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('@/lib/navigation/appRoute', () => ({ navigateToAppUrl: navigate }));

function Link({ onFollow }: { onFollow?: () => void }) {
  return <a {...useAppLink()('/pro', onFollow)}>Pro</a>;
}

afterEach(() => {
  cleanup();
  navigate.mockClear();
});

it('follows a plain click inside the app', () => {
  const onFollow = vi.fn();
  render(<Link onFollow={onFollow} />);
  const link = screen.getByRole('link', { name: 'Pro' });
  expect(link.getAttribute('href')).toBe('/pro');
  const click = createEvent.click(link);
  fireEvent(link, click);
  expect(click.defaultPrevented).toBe(true);
  expect(onFollow).toHaveBeenCalledOnce();
  expect(navigate).toHaveBeenCalledWith('/pro');
});

it.each([
  { metaKey: true },
  { ctrlKey: true },
  { shiftKey: true },
  { altKey: true },
  { button: 1 },
])('leaves %o to the browser', (init) => {
  const onFollow = vi.fn();
  render(<Link onFollow={onFollow} />);
  const link = screen.getByRole('link', { name: 'Pro' });
  const click = createEvent.click(link, init);
  fireEvent(link, click);
  expect(click.defaultPrevented).toBe(false);
  expect(onFollow).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
});
