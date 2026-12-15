/** @vitest-environment happy-dom */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

it('embeds the public city and accepts room navigation only from its frame', async () => {
  const { settings } = (
    window as unknown as Window & {
      happyDOM: {
        settings: { enableIframePageLoading: boolean; fetch: { interceptor: unknown } };
      };
    }
  ).happyDOM;
  // happy-dom 21 leaves iframes unloaded, with no contentWindow, unless this is on.
  settings.enableIframePageLoading = true;
  settings.fetch.interceptor = {
    beforeAsyncRequest: async () =>
      new Response('<!doctype html><title>City fixture</title>', {
        headers: { 'Content-Type': 'text/html' },
      }),
  };
  vi.stubEnv('VITE_BIG_O_CITY_ORIGIN', 'https://city.linearbits.com');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as WebGL2RenderingContext);
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=big-o-city&chamber=city-array-avenue',
  );
  const { RoomsStudioContent } = await import('./RoomsStudioContent');
  render(<RoomsStudioContent />);

  const frame = screen.getByTitle('Big O City 3D room') as HTMLIFrameElement;
  expect(frame.src).toContain('https://city.linearbits.com/?embed=1');
  expect(frame.referrerPolicy).toBe('origin');
  expect(frame.contentWindow).not.toBeNull();

  const navigate = (origin: string, source: MessageEventSource | null) =>
    act(() =>
      window.dispatchEvent(
        new MessageEvent('message', {
          origin,
          source,
          data: { type: 'linearbits:city:chamber', chamber: 'city-hash-market' },
        }),
      ),
    );
  navigate('https://other.example', frame.contentWindow);
  navigate('https://city.linearbits.com', window);
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('city-array-avenue');

  navigate('https://city.linearbits.com', frame.contentWindow);
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('city-hash-market');
});
