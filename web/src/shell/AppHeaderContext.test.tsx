/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AppHeaderActions,
  AppHeaderPageBar,
  AppHeaderProvider,
  useAppHeader,
  useAppHeaderActionHostRefs,
  useAppHeaderModuleNavClaimed,
  useAppHeaderPageBarInHeader,
  useAppHeaderState,
} from './AppHeaderContext';

let pageRenders = 0;

function Page({ title }: { title: string }) {
  pageRenders += 1;
  useAppHeader({ title });
  return (
    <AppHeaderActions>
      <button type="button">Page action</button>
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

  it('attaches a page bar under the header without taking the app tabs', () => {
    function Subbar() {
      const { setPageBarHost: setHost } = useAppHeaderActionHostRefs();
      const claimed = useAppHeaderModuleNavClaimed();
      return <div data-testid="subbar" data-claimed={claimed} ref={setHost} />;
    }
    function Bar() {
      const inHeader = useAppHeaderPageBarInHeader();
      return (
        <AppHeaderPageBar className="page-tokens">
          <button type="button">{inHeader ? 'In header' : 'In place'}</button>
        </AppHeaderPageBar>
      );
    }
    render(
      <AppHeaderProvider>
        <Subbar />
        <Bar />
      </AppHeaderProvider>,
    );

    const subbar = screen.getByTestId('subbar');
    const button = screen.getByRole('button', { name: 'In header' });
    expect(subbar.contains(button)).toBe(true);
    expect(button.parentElement?.className).toBe('app-header-pagebar page-tokens');
    expect(subbar.dataset.claimed).toBe('false');
  });

  it('keeps a page bar in place without a header', () => {
    function Bar() {
      const inHeader = useAppHeaderPageBarInHeader();
      return (
        <div data-testid="page">
          <AppHeaderPageBar>
            <button type="button">{inHeader ? 'In header' : 'In place'}</button>
          </AppHeaderPageBar>
        </div>
      );
    }
    render(
      <AppHeaderProvider>
        <Bar />
      </AppHeaderProvider>,
    );
    expect(
      screen.getByTestId('page').contains(screen.getByRole('button', { name: 'In place' })),
    ).toBe(true);
  });

  it('still requires the provider', () => {
    function Orphan() {
      useAppHeaderState();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow(/AppHeaderProvider/);
  });
});
