/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SharePageButton } from './SharePageButton';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { resetAnalyticsForTests } from '@/lib/analytics/track';

const writeText = vi.fn<(text: string) => Promise<void>>();

vi.mock('@linearbits/shared/browser/clipboard', () => ({
  copyText: (text: string) =>
    writeText(text).then(
      () => true,
      () => false,
    ),
}));

function dataLayer(): { event: string; surface?: string; channel?: string }[] {
  return (window as Window & { dataLayer?: never[] }).dataLayer ?? [];
}

function setShare(share: ((data: ShareData) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
}

describe('SharePageButton', () => {
  beforeEach(() => {
    window.localStorage.clear();
    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    resetAnalyticsForTests();
    resetConsentForTests();
    setConsent(true);
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    window.history.replaceState({}, '', '/learn/problems/two-sum');
  });

  afterEach(() => {
    cleanup();
    setShare(undefined);
  });

  it('uses the web share sheet when the browser has one and reports native', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined);
    setShare(share);
    render(<SharePageButton surface="learning_problem" title="Two sum" text="Walk it." />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    });
    expect(share).toHaveBeenCalledWith({
      title: 'Two sum',
      text: 'Walk it.',
      url: 'http://localhost:4321/learn/problems/two-sum',
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(dataLayer()).toEqual([
      { event: 'share_click', surface: 'learning_problem', channel: 'native' },
    ]);
  });

  it("drops this visitor's promo, referral, campaign and checkout params from the shared link", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue(undefined);
    setShare(share);
    window.history.replaceState(
      {},
      '',
      '/learn/problems/two-sum?promo=FRIEND&ref=abc&utm_source=x&billing=success&auth_new=1&tab=hints',
    );
    render(<SharePageButton surface="learning_problem" title="Two sum" text="Walk it." />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    });
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'http://localhost:4321/learn/problems/two-sum?tab=hints' }),
    );
  });

  it('reports nothing when the sheet is dismissed', async () => {
    const abort = Object.assign(new Error('dismissed'), { name: 'AbortError' });
    setShare(vi.fn().mockRejectedValue(abort));
    render(<SharePageButton surface="learning_problem" title="Two sum" text="Walk it." />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    });
    expect(dataLayer()).toEqual([]);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to the clipboard, shows "Link copied" and reports copy', async () => {
    setShare(undefined);
    render(
      <SharePageButton
        surface="memory_scenes"
        title="Scene Book"
        text="On the page."
        url="/learn/scenes"
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    });
    expect(writeText).toHaveBeenCalledWith('http://localhost:4321/learn/scenes');
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeTruthy();
    expect(dataLayer()).toEqual([
      { event: 'share_click', surface: 'memory_scenes', channel: 'copy' },
    ]);
  });

  it('opens an X intent when neither the sheet nor the clipboard works', async () => {
    setShare(undefined);
    writeText.mockRejectedValue(new Error('denied'));
    const tab = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    try {
      render(
        <SharePageButton
          surface="onboarding"
          title="Done"
          text="I finished the hall"
          url="/start#room"
        >
          Share your room
        </SharePageButton>,
      );
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Share your room' }));
      });
      expect(open).toHaveBeenCalledTimes(1);
      const [href, target] = open.mock.calls[0]!;
      const intent = new URL(String(href));
      expect(intent.origin + intent.pathname).toBe('https://x.com/intent/post');
      expect(intent.searchParams.get('text')).toBe(
        'I finished the hall http://localhost:4321/start#room',
      );
      expect(target).toBe('_blank');
      // A `noopener` feature string would make window.open return null even on
      // success; the opener is cut on the returned tab instead.
      expect(open.mock.calls[0]![2]).toBeUndefined();
      expect(tab.opener).toBeNull();
      expect(dataLayer()).toEqual([{ event: 'share_click', surface: 'onboarding', channel: 'x' }]);
    } finally {
      open.mockRestore();
    }
  });

  it('carries no event without analytics consent', async () => {
    setConsent(false);
    setShare(undefined);
    render(<SharePageButton surface="learning_problem" title="Two sum" text="Walk it." />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(dataLayer()).toEqual([]);
  });

  it('offers social destinations and a copyable Instagram caption for a public problem', async () => {
    setShare(undefined);
    render(
      <SharePageButton
        surface="learning_problem"
        title="Two sum"
        text="Try Two sum on LinearBits."
        url="/learn/problems/prep-arrays-two-sum"
        showSocialOptions
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    const problemUrl = 'http://localhost:4321/learn/problems/prep-arrays-two-sum';
    const linkedIn = screen.getByRole('link', { name: 'LinkedIn' });
    const facebook = screen.getByRole('link', { name: 'Facebook' });
    expect(new URL(linkedIn.getAttribute('href')!).searchParams.get('url')).toBe(problemUrl);
    expect(new URL(facebook.getAttribute('href')!).searchParams.get('u')).toBe(problemUrl);
    expect(linkedIn.getAttribute('rel')).toBe('noopener noreferrer');
    expect(facebook.getAttribute('rel')).toBe('noopener noreferrer');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy for Instagram' }));
    });
    expect(writeText).toHaveBeenCalledWith(`Try Two sum on LinearBits.\n\n${problemUrl}`);
    expect(screen.getByRole('button', { name: 'Caption copied' })).toBeTruthy();
    expect(dataLayer()).toEqual([
      { event: 'share_click', surface: 'learning_problem', channel: 'instagram_copy' },
    ]);
  });

  it('records the selected social destination and closes the menu', () => {
    setShare(undefined);
    render(
      <SharePageButton
        surface="learning_problem"
        title="Two sum"
        text="Try it."
        showSocialOptions
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    fireEvent.click(screen.getByRole('link', { name: 'LinkedIn' }));
    expect(screen.queryByRole('link', { name: 'Facebook' })).toBeNull();
    expect(dataLayer()).toEqual([
      { event: 'share_click', surface: 'learning_problem', channel: 'linkedin' },
    ]);
  });

  it('gives focus back to the Share button when a menu item closes the menu', async () => {
    setShare(undefined);
    render(
      <SharePageButton
        surface="learning_problem"
        title="Two sum"
        text="Try it."
        showSocialOptions
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    const copyLink = screen.getByRole('button', { name: 'Copy link' });
    copyLink.focus();
    await act(async () => {
      fireEvent.click(copyLink);
    });
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(document.activeElement?.classList.contains('share-page-button')).toBe(true);
  });
});
