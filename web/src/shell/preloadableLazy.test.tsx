// @vitest-environment happy-dom

import { Suspense } from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { preloadableLazy } from './preloadableLazy';

function Panel({ label }: { label: string }) {
  return <p>{label}</p>;
}

describe('preloadableLazy', () => {
  it('renders on the first frame, with no fallback, once preloaded', async () => {
    const load = vi.fn(async () => Panel);
    const Lazy = preloadableLazy(load);
    await Lazy.preload();
    render(
      <Suspense fallback={<p>loading</p>}>
        <Lazy label="ready" />
      </Suspense>,
    );
    expect(screen.getByText('ready')).toBeTruthy();
    expect(screen.queryByText('loading')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('falls back like React.lazy when mounted before the chunk arrives', async () => {
    let resolve!: (component: typeof Panel) => void;
    const Lazy = preloadableLazy(() => new Promise<typeof Panel>((done) => (resolve = done)));
    const tree = (label: string) => (
      <Suspense fallback={<p>loading</p>}>
        <Lazy label={label} />
      </Suspense>
    );
    const { rerender } = render(tree('ready'));
    expect(screen.getByText('loading')).toBeTruthy();
    await act(async () => resolve(Panel));
    const node = await screen.findByText('ready');
    rerender(tree('again'));
    expect(screen.getByText('again')).toBe(node);
  });
});
