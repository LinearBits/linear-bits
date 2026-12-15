// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdPrerenderShell } from './prerenderShellHold';

function mountRoot(inner: string) {
  const root = document.createElement('div');
  root.id = 'root';
  root.innerHTML = inner;
  document.body.append(root);
  return root;
}

const PRERENDER =
  '<main class="boot-shell seo-prerender-shell"><h1>Two Sum</h1><p>Find two numbers.</p></main>';

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('holdPrerenderShell', () => {
  it('leaves a plain boot screen to React', () => {
    const root = mountRoot('<main class="boot-shell"><h1>My Learning</h1></main>');
    expect(holdPrerenderShell(root)).toBeNull();
    expect(root.querySelector('.boot-shell')).toBeTruthy();
  });

  it('keeps the prerendered page up through the route skeleton, then lets the page in', async () => {
    const root = mountRoot(PRERENDER);
    holdPrerenderShell(root);

    const held = document.querySelector<HTMLElement>('[data-prerender-hold]');
    expect(held?.parentElement).toBe(document.body);
    expect(held?.getAttribute('aria-hidden')).toBe('true');
    expect(held?.inert).toBe(true);
    expect(root.children).toHaveLength(0);

    root.innerHTML = '<header>LinearBits</header><div data-route-skeleton="page"></div>';
    await Promise.resolve();
    expect(document.querySelector('[data-prerender-hold]')).toBeTruthy();

    root.innerHTML = '<header>LinearBits</header><main><h1>Two Sum</h1></main>';
    await vi.waitFor(() => expect(document.querySelector('[data-prerender-hold]')).toBeNull());
  });

  it('never hides the app past its limit', () => {
    vi.useFakeTimers();
    const root = mountRoot(PRERENDER);
    holdPrerenderShell(root, 1000);
    root.innerHTML = '<div data-route-skeleton="page"></div>';

    vi.advanceTimersByTime(1000);
    expect(document.querySelector('[data-prerender-hold]')).toBeNull();
  });
});
