/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { MIND_MAP_ATLAS_TAB_IDS, mindMapAtlasTab } from './mindMapAtlasData';
import { MIND_MAPS_PROMISE } from '@/lib/seo/site';
import { MindMapsPage } from './MindMapsPage';

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: vi.fn(),
  useAppHeaderPageBarInHeader: () => false,
  AppHeaderPageBar: ({ children }: { children: ReactNode }) => children,
}));

const last = MIND_MAP_ATLAS_TAB_IDS[MIND_MAP_ATLAS_TAB_IDS.length - 1]!;
const second = MIND_MAP_ATLAS_TAB_IDS[1]!;
const appHeader = vi.mocked(useAppHeader);

beforeEach(() => {
  appHeader.mockClear();
  document.title = 'Before mind maps';
});

describe('MindMapsPage', () => {
  it('opens the first map and keeps the default slide off the URL', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);

    expect(screen.getByRole('heading', { name: 'Arrays', level: 1 })).toBeTruthy();
    expect(screen.getByText('Mind maps')).toBeTruthy();
    expect(screen.getByText(MIND_MAPS_PROMISE)).toBeTruthy();
    expect(window.location.pathname).toBe('/learn/mind-maps');
    expect(appHeader).toHaveBeenCalledWith({ title: 'Arrays' });
    expect(document.title).toBe('Mind maps · LinearBits');
  });

  it('deep-links a single map from the pathname', () => {
    window.history.replaceState({}, '', '/learn/mind-maps/dynamic-programming');
    render(<MindMapsPage />);

    expect(screen.getByRole('heading', { name: 'Dynamic Programming', level: 1 })).toBeTruthy();
    expect(appHeader).toHaveBeenCalledWith({ title: 'Dynamic Programming' });
    expect(document.title).toBe('Dynamic Programming mind map · LinearBits');
  });

  it('scrolls to the board with the labeled map control', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    const { container } = render(<MindMapsPage />);
    const stage = container.querySelector<HTMLElement>('.mind-map-deck__stage')!;
    const scroll = vi.spyOn(stage, 'scrollIntoView').mockImplementation(() => {});

    fireEvent.click(screen.getByRole('button', { name: 'Scroll to map' }));

    expect(scroll).toHaveBeenCalledOnce();
  });

  it('updates the canonical when navigation keeps the same board but changes the page', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);
    const canonical = () => document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
    const hubUrl = canonical();

    act(() => pushAppUrl('/learn/mind-maps/arrays'));

    expect(canonical()).toBe(`${hubUrl}/arrays`);
    expect(document.title).toBe('Arrays mind map · LinearBits');

    act(() => {
      window.history.replaceState({}, '', '/learn/mind-maps');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(canonical()).toBe(hubUrl);
    expect(document.title).toBe('Mind maps · LinearBits');
  });

  it('wraps around both ends of the deck with the pager', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Previous mind map' })[0]!);
    expect(window.location.pathname).toBe(`/learn/mind-maps/${last}`);
    expect(
      screen.getByRole('heading', { name: mindMapAtlasTab(last).title, level: 1 }),
    ).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Next mind map' })[0]!);
    expect(window.location.pathname).toBe('/learn/mind-maps');
  });

  it('steps the deck with the arrow keys', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(window.location.pathname).toBe(`/learn/mind-maps/${second}`);
    expect(
      screen.getByRole('heading', { name: mindMapAtlasTab(second).title, level: 1 }),
    ).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(window.location.pathname).toBe('/learn/mind-maps');
  });

  it('leaves the deck alone while a modal is open, wherever focus rests', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    try {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(window.location.pathname).toBe('/learn/mind-maps');
    } finally {
      modal.remove();
    }
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(window.location.pathname).toBe(`/learn/mind-maps/${second}`);
  });

  it('does not leave a map while its linked scene is still opening', () => {
    const [branch] = mindMapAtlasTab('arrays').branches;
    window.history.replaceState({}, '', `/learn/mind-maps?scene=mind:arrays:${branch.id}`);
    render(<MindMapsPage />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(window.location.pathname).toBe('/learn/mind-maps');
    expect(new URLSearchParams(window.location.search).get('scene')).toBe(
      `mind:arrays:${branch.id}`,
    );
  });

  it('jumps to any map from the slide dots', () => {
    window.history.replaceState({}, '', '/learn/mind-maps');
    render(<MindMapsPage />);

    const target = mindMapAtlasTab('graphs');
    fireEvent.click(screen.getByRole('button', { name: `${target.title} — map 12` }));

    expect(window.location.pathname).toBe('/learn/mind-maps/graphs');
    expect(screen.getByRole('heading', { name: target.title, level: 1 })).toBeTruthy();
    expect(document.title).toBe('Graphs mind map · LinearBits');
  });

  it.each([
    ['/learn/mind-maps/graphs/extra', '/learn/mind-maps/graphs'],
    ['/learn/mind-maps//graphs', '/learn/mind-maps'],
  ])('canonicalizes malformed map path %s', (pathname, canonical) => {
    window.history.replaceState({}, '', pathname);
    render(<MindMapsPage />);

    expect(window.location.pathname).toBe(canonical);
  });

  it('does not reclaim an unrelated route while its URL subscriber is still mounted', () => {
    window.history.replaceState({}, '', '/learn/mind-maps/graphs');
    render(<MindMapsPage />);

    act(() => pushAppUrl('/profile'));

    expect(window.location.pathname).toBe('/profile');
  });

  it('hides branch bodies behind recall mode until a piece is snapped in', () => {
    window.history.replaceState({}, '', '/learn/mind-maps/dynamic-programming');
    render(<MindMapsPage />);

    const [firstBranch] = mindMapAtlasTab('dynamic-programming').branches;
    expect(screen.getByText(firstBranch.signal)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    expect(screen.queryByText(firstBranch.signal)).toBeNull();

    act(() => {
      fireEvent.click(
        screen.getByRole('button', {
          name: `Reveal ${firstBranch.hook}: ${firstBranch.title}`,
        }),
      );
    });
    expect(screen.getByText(firstBranch.signal)).toBeTruthy();
  });

  it('forgets revealed pieces when recall mode is left and entered again', () => {
    window.history.replaceState({}, '', '/learn/mind-maps/dynamic-programming');
    render(<MindMapsPage />);
    const [firstBranch] = mindMapAtlasTab('dynamic-programming').branches;

    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    fireEvent.click(
      screen.getByRole('button', { name: `Reveal ${firstBranch.hook}: ${firstBranch.title}` }),
    );
    expect(screen.getByText(firstBranch.signal)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recall on' }));
    expect(screen.getByText(firstBranch.signal)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    expect(screen.queryByText(firstBranch.signal)).toBeNull();
  });

  it('starts recall with hidden pieces when returning to a previously visited map', () => {
    window.history.replaceState({}, '', '/learn/mind-maps/dynamic-programming');
    render(<MindMapsPage />);
    const [firstBranch] = mindMapAtlasTab('dynamic-programming').branches;
    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    fireEvent.click(
      screen.getByRole('button', { name: `Reveal ${firstBranch.hook}: ${firstBranch.title}` }),
    );
    expect(screen.getByText(firstBranch.signal)).toBeTruthy();

    act(() => pushAppUrl('/learn/mind-maps/graphs'));
    act(() => {
      window.history.replaceState({}, '', '/learn/mind-maps/dynamic-programming');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByRole('button', { name: 'Recall on' })).toBeTruthy();
    expect(screen.queryByText(firstBranch.signal)).toBeNull();
  });
});
