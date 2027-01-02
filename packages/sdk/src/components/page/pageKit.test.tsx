import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToggleSwitch } from './PageKitControls';
import {
  createLocalPagePrefsStore,
  KpiRow,
  PageFrame,
  PageKitProvider,
  PanelBoundary,
  parsePagePrefs,
  useScreenPref,
  type PageKitHost,
} from '../../ui';

afterEach(() => localStorage.clear());

function Folded() {
  const [folded, setFolded] = useScreenPref<boolean>('folded', false, { scope: 'demo' });
  return (
    <button tabIndex={0} type="button" onClick={() => setFolded(!folded)}>
      {folded ? 'folded' : 'open'}
    </button>
  );
}

describe('page kit host', () => {
  it('keeps the summary toggle beside its own label and restores the figures on demand', () => {
    const prefs = createLocalPagePrefsStore('test.figures');
    render(
      <PageKitProvider value={{ prefs }}>
        <KpiRow label="Stock figures">
          <dt>Products</dt>
          <dd>376</dd>
        </KpiRow>
      </PageKitProvider>,
    );
    const hide = screen.getByRole('button', { name: 'Hide stock figures' });
    expect(screen.getByText('Stock figures').parentElement?.contains(hide)).toBe(true);
    expect(hide.classList.contains('absolute')).toBe(false);
    fireEvent.click(hide);
    expect(prefs.getSnapshot().showKpis).toBe(false);
    expect(screen.queryByText('Products')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show stock figures' }));
    expect(prefs.getSnapshot().showKpis).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText('Stock figures'));
  });

  it('uses host colors outside a module and keeps a saving switch focusable', () => {
    const change = vi.fn();
    const { rerender } = render(<ToggleSwitch label="Show archived" checked onChange={change} />);
    const toggle = screen.getByRole('switch', { name: 'Show archived' });
    expect(toggle.className).toContain('var(--eh,var(--accent))');
    expect(toggle.firstElementChild?.className).toContain('from-white');
    toggle.focus();
    fireEvent.click(toggle);
    expect(change).toHaveBeenCalledWith(false);
    rerender(<ToggleSwitch label="Show archived" checked={false} busy onChange={change} />);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('keeps screen preferences in the provided store and forgets the fallback value', () => {
    const prefs = createLocalPagePrefsStore('test.prefs');
    render(
      <PageKitProvider value={{ prefs }}>
        <Folded />
      </PageKitProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'open' }));
    expect(prefs.getSnapshot().screenPrefs).toEqual({ demo: { folded: true } });
    expect(parsePagePrefs(localStorage.getItem('test.prefs')).screenPrefs).toEqual({
      demo: { folded: true },
    });
    fireEvent.click(screen.getByRole('button', { name: 'folded' }));
    expect(prefs.getSnapshot().screenPrefs).toEqual({});
  });

  it('drops malformed stored preferences', () => {
    expect(parsePagePrefs('{"showKpis":"yes","screenPrefs":{"a":{"b":{}}}}')).toEqual({
      showKpis: true,
      showLedes: true,
      screenPrefs: {},
    });
    expect(parsePagePrefs('not json').showLedes).toBe(true);
  });

  it('draws the host frame when one is given, else its own', () => {
    const prefs = createLocalPagePrefsStore('test.frame');
    const host: PageKitHost = {
      prefs,
      Frame: ({ title, children }) => (
        <div data-testid="host-frame">
          {title}
          {children}
        </div>
      ),
    };
    const { unmount } = render(
      <PageKitProvider value={host}>
        <PageFrame title="Games">body</PageFrame>
      </PageKitProvider>,
    );
    expect(screen.getByTestId('host-frame').textContent).toBe('Gamesbody');
    unmount();
    render(
      <PageKitProvider value={{ prefs }}>
        <PageFrame title="Games" description="Play together">
          body
        </PageFrame>
      </PageKitProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Games' })).toBeTruthy();
    expect(screen.getByText('Play together')).toBeTruthy();
  });

  it('reports a panel crash to the host and lets the host take over a retry', () => {
    const onPanelCrash = vi.fn();
    const onPanelRetry = vi.fn(() => true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = true;
    function Boom() {
      if (fail) throw new Error('boom');
      return <p>fine</p>;
    }
    render(
      <PageKitProvider
        value={{ prefs: createLocalPagePrefsStore('test.crash'), onPanelCrash, onPanelRetry }}
      >
        <PanelBoundary what="the board">
          <Boom />
        </PanelBoundary>
      </PageKitProvider>,
    );
    expect(onPanelCrash).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'boom' }),
      expect.objectContaining({ what: 'the board' }),
    );
    fail = false;
    act(() => fireEvent.click(screen.getByRole('button', { name: /try again/i })));
    expect(onPanelRetry).toHaveBeenCalled();
    expect(screen.queryByText('fine')).toBeNull();
  });
});
