/** @vitest-environment happy-dom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { replaceAppUrl } from './appRoute';
import { useAppPathname, useAppSearch } from './useAppLocation';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function Path({ id }: { id: string }) {
  return <p data-testid={id}>{`${useAppPathname()}${useAppSearch()}`}</p>;
}

describe('useAppPathname', () => {
  it('shares one window subscription between every reader and follows app and browser moves', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const popstateAdds = () =>
      add.mock.calls.filter(([type]) => String(type) === 'popstate').length;
    window.history.replaceState(null, '', '/learn');

    const runtime = createTestRuntime();
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <Path id="a" />
        <Path id="b" />
        <Path id="c" />
      </RuntimeProvider>,
    );
    expect(popstateAdds()).toBe(1);
    expect(screen.getByTestId('a').textContent).toBe('/learn');

    act(() => replaceAppUrl('/pricing?plan=pro'));
    expect(screen.getByTestId('b').textContent).toBe('/pricing?plan=pro');

    act(() => {
      window.history.pushState(null, '', '/jobs');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('c').textContent).toBe('/jobs');

    view.unmount();
    expect(remove.mock.calls.filter(([type]) => String(type) === 'popstate')).toHaveLength(1);
  });
});
