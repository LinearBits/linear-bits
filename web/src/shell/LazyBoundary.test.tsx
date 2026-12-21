// @vitest-environment happy-dom

import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LazyBoundary } from './LazyBoundary';
import { preloadableLazy } from './preloadableLazy';

function Panel() {
  return <p>ready</p>;
}

it('shows the content within a frame of its chunk arriving, not after React holds the fallback', async () => {
  let arrive!: (component: typeof Panel) => void;
  const Lazy = preloadableLazy(() => new Promise<typeof Panel>((resolve) => (arrive = resolve)));
  render(
    <LazyBoundary fallback={<p>loading</p>}>
      <Lazy />
    </LazyBoundary>,
  );
  expect(screen.getByText('loading')).toBeTruthy();
  // `act` flushes the hold itself; outside it React keeps its real timing.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  try {
    arrive(Panel);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByText('ready')).toBeTruthy();
    expect(screen.queryByText('loading')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
  await act(async () => {});
});
