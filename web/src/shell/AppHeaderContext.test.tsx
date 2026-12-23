/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AppHeaderActions,
  AppHeaderProvider,
  useAppHeader,
  useAppHeaderActionHostRefs,
  useAppHeaderActionsAvailable,
  useAppHeaderState,
} from './AppHeaderContext';

let pageRenders = 0;

function Page({ title }: { title: string }) {
  pageRenders += 1;
  useAppHeader({ title });
  return (
    <AppHeaderActions>
      <button tabIndex={0} type="button">
        Page action
      </button>
    </AppHeaderActions>
  );
}

function HeaderProbe() {
  const { title } = useAppHeaderState();
  const { setActionsHost } = useAppHeaderActionHostRefs();
  return (
    <>
      <span data-testid="title">{title ?? ''}</span>
      <div data-testid="actions" ref={setActionsHost} />
    </>
  );
}

describe('AppHeaderProvider', () => {
  // Every page root calls `useAppHeader` for the setter alone. Sharing one
  // context value with the state made its own mount-time declaration re-render
  // the whole page a second time.
  it('does not re-render a page for its own header declaration', () => {
    pageRenders = 0;
    const { rerender } = render(
      <AppHeaderProvider>
        <HeaderProbe />
        <Page title="Pricing" />
      </AppHeaderProvider>,
    );

    expect(screen.getByTestId('title').textContent).toBe('Pricing');
    expect(
      screen.getByTestId('actions').contains(screen.getByRole('button', { name: 'Page action' })),
    ).toBe(true);
    expect(pageRenders).toBe(1);

    rerender(
      <AppHeaderProvider>
        <HeaderProbe />
        <Page title="Store" />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('title').textContent).toBe('Store');
    expect(pageRenders).toBe(2);
  });

  it('reports whether the header actions host is available', () => {
    function ActionsProbe() {
      const available = useAppHeaderActionsAvailable();
      return <span data-testid="avail">{String(available)}</span>;
    }
    const { rerender } = render(
      <AppHeaderProvider>
        <ActionsProbe />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('avail').textContent).toBe('false');
    rerender(
      <AppHeaderProvider>
        <HeaderProbe />
        <ActionsProbe />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('avail').textContent).toBe('true');
  });

  it('still requires the provider', () => {
    function Orphan() {
      useAppHeaderState();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow(/AppHeaderProvider/);
  });
});
