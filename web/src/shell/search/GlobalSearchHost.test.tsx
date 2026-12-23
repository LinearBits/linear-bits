/** @vitest-environment happy-dom */
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RefObject } from 'react';
import { openGlobalSearch } from '@/lib/search/searchEvents';
import { GlobalSearchHost } from './GlobalSearchHost';

const mocks = vi.hoisted(() => ({
  prefetchCatalogProvider: vi.fn(() => Promise.resolve({})),
  dialogThrows: false,
  push: vi.fn(),
}));

vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: mocks.push }),
}));

vi.mock('@/shell/prefetchRouteChunks', () => ({
  prefetchCatalogProvider: mocks.prefetchCatalogProvider,
}));

vi.mock('./GlobalSearch', () => ({
  GlobalSearchDialog: ({
    open,
    returnFocus,
  }: {
    open: boolean;
    returnFocus?: RefObject<HTMLElement | null>;
  }) => {
    if (mocks.dialogThrows && open) throw new Error('search dialog failed');
    return <div data-testid="global-search-dialog" data-return-id={returnFocus?.current?.id} />;
  },
}));

describe('GlobalSearchHost', () => {
  beforeEach(() => {
    mocks.prefetchCatalogProvider.mockClear();
    mocks.push.mockClear();
    mocks.dialogThrows = false;
  });

  it('keeps the touch opener even when the browser leaves focus on the document', async () => {
    const view = render(
      <>
        <button tabIndex={0} id="touch-opener">
          Open search
        </button>
        <GlobalSearchHost />
      </>,
    );
    const trigger = view.getByRole('button', { name: 'Open search' });
    expect(document.activeElement).not.toBe(trigger);
    act(() => openGlobalSearch(trigger));
    expect((await view.findByTestId('global-search-dialog')).getAttribute('data-return-id')).toBe(
      trigger.id,
    );
  });

  it('closes search with a note when the dialog fails, leaving the page alone', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.dialogThrows = true;
    const view = render(
      <div>
        <p>page body</p>
        <GlobalSearchHost />
      </div>,
    );
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    await waitFor(() => expect(mocks.push).toHaveBeenCalledTimes(1));
    expect(view.getByText('page body')).toBeTruthy();
    expect(view.queryByTestId('global-search-dialog')).toBeNull();

    // The next opening is a fresh try.
    mocks.dialogThrows = false;
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    await view.findByTestId('global-search-dialog');
    consoleError.mockRestore();
  });

  // Marketing / mind-map routes never mount CatalogProvider, so without
  // this the dialog searches the empty boot catalog and finds no problems.
  it('warms the catalog chunk on first open', async () => {
    render(<GlobalSearchHost audienceKey="guest" authLoading={false} />);
    expect(mocks.prefetchCatalogProvider).not.toHaveBeenCalled();

    await act(async () => fireEvent.keyDown(window, { key: 'k', metaKey: true }));

    expect(mocks.prefetchCatalogProvider).toHaveBeenCalledOnce();
  });

  it('warms once even when the dialog is toggled again', async () => {
    render(<GlobalSearchHost audienceKey="guest" authLoading={false} />);
    await act(async () => fireEvent.keyDown(window, { key: 'k', metaKey: true }));

    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    expect(mocks.prefetchCatalogProvider).toHaveBeenCalledOnce();
  });

  it('does not open over a surface that already claimed the shortcut', () => {
    render(<GlobalSearchHost audienceKey="guest" authLoading={false} />);
    const event = new KeyboardEvent('keydown', {
      key: 'k',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();
    window.dispatchEvent(event);
    expect(mocks.prefetchCatalogProvider).not.toHaveBeenCalled();
  });

  // Offline, or after a deploy replaced the chunks, the warm rejects. An escaping
  // rejection reaches the crash reporter's unhandledrejection listener and burns
  // a beacon slot on a benign prefetch miss.
  it('swallows a failed warm instead of leaving an unhandled rejection', async () => {
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);
    mocks.prefetchCatalogProvider.mockRejectedValueOnce(new Error('offline'));

    const view = render(<GlobalSearchHost audienceKey="guest" authLoading={false} />);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    await view.findByTestId('global-search-dialog');
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', onRejection);

    expect(rejections).toEqual([]);
  });

  it('retries a failed warm the next time search opens', async () => {
    mocks.prefetchCatalogProvider.mockRejectedValueOnce(new Error('offline'));
    render(<GlobalSearchHost />);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    await waitFor(() => expect(mocks.prefetchCatalogProvider).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));

    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    await waitFor(() => expect(mocks.prefetchCatalogProvider).toHaveBeenCalledTimes(2));
  });
});
