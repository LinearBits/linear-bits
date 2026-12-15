// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { SceneCardNodeBody } from './SceneCardNodeBody';

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({
    setNodes: vi.fn(),
  }),
}));

vi.mock('@/lib/memory/memoryRoomScenes', () => ({
  MEMORY_ROOM_SCENES: [
    {
      id: 'two-pointers',
      kind: 'technique',
      folder: 'algorithms-house',
      name: 'Two Pointers Hall',
      blurb: 'Two walkers start at opposite ends and close on the answer.',
    },
    {
      id: 'sliding-window',
      kind: 'technique',
      folder: 'algorithms-house',
      name: 'Sliding Window Atrium',
      blurb: 'An expanding and shrinking frame slides along the horizon.',
    },
  ],
}));

vi.mock('@/lib/memory/palaceMemorySceneAssets', () => ({
  palaceMemorySceneAssetPath: () => '/art/two-pointers.webp',
}));

describe('SceneCardNodeBody', () => {
  it('renders default memory room details and loci cards', () => {
    render(<SceneCardNodeBody sceneId="two-pointers" />);

    expect(screen.getAllByText('Two Pointers Hall').length).toBeGreaterThan(0);
    expect(screen.getByText(/Two walkers start at opposite ends/i)).toBeDefined();
    expect(screen.getByText(/Entrance Arch/i)).toBeDefined();
    expect(screen.getByText(/Initialize pointers at left = 0/i)).toBeDefined();
  });

  it('navigates to next and previous loci', () => {
    render(<SceneCardNodeBody sceneId="two-pointers" />);

    // Click next locus button
    const nextBtn = screen.getByRole('button', { name: /Next locus/i });
    fireEvent.click(nextBtn);

    expect(screen.getByText(/Center Scales/i)).toBeDefined();
    expect(screen.getByText(/Compute sum = arr\[left\] \+ arr\[right\]/i)).toBeDefined();

    // Click previous locus button
    const prevBtn = screen.getByRole('button', { name: /Previous locus/i });
    fireEvent.click(prevBtn);

    expect(screen.getByText(/Entrance Arch/i)).toBeDefined();
  });

  it('toggles auto tour mode on and off', () => {
    vi.useFakeTimers();
    render(<SceneCardNodeBody sceneId="two-pointers" />);

    const tourBtn = screen.getByRole('button', { name: /Walk Loci/i });
    fireEvent.click(tourBtn);

    expect(screen.getByText(/Walking/i)).toBeDefined();

    // Step forward automatically via timer
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText(/Center Scales/i)).toBeDefined();

    // Pause tour
    const pauseBtn = screen.getByRole('button', { name: /Walking/i });
    fireEvent.click(pauseBtn);
    expect(screen.getByText(/Walk Loci/i)).toBeDefined();

    vi.useRealTimers();
  });

  it('holds the auto tour while the tab is hidden', () => {
    vi.useFakeTimers();
    const setVisibility = (state: 'visible' | 'hidden') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const scrubs: unknown[] = [];
    const onScrub = (event: Event) => scrubs.push((event as CustomEvent).detail);
    window.addEventListener('linear:scene-locus-scrub', onScrub);
    try {
      render(<SceneCardNodeBody sceneId="two-pointers" />);
      fireEvent.click(screen.getByRole('button', { name: /Walk Loci/i }));
      act(() => setVisibility('hidden'));
      act(() => {
        vi.advanceTimersByTime(30000);
      });
      expect(screen.getByText(/Entrance Arch/i)).toBeDefined();
      expect(scrubs).toHaveLength(0);

      act(() => setVisibility('visible'));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByText(/Center Scales/i)).toBeDefined();
    } finally {
      window.removeEventListener('linear:scene-locus-scrub', onScrub);
      setVisibility('visible');
      vi.useRealTimers();
    }
  });

  it('switches memory scene when selected from dropdown', () => {
    render(<SceneCardNodeBody sceneId="two-pointers" />);

    const select = screen.getByRole('combobox', { name: /Select Memory Room/i });
    fireEvent.change(select, { target: { value: 'sliding-window' } });

    expect(screen.getAllByText('Sliding Window Atrium').length).toBeGreaterThan(0);
    expect(screen.getByText(/An expanding and shrinking frame/i)).toBeDefined();
  });

  it('gives each radar card its own SVG defs', () => {
    const { container } = render(
      <>
        <SceneCardNodeBody id="scene-a" sceneId="two-pointers" />
        <SceneCardNodeBody id="scene-b" sceneId="two-pointers" />
      </>,
    );
    for (const radar of screen.getAllByRole('button', { name: /Radar/i })) fireEvent.click(radar);

    const patterns = Array.from(container.querySelectorAll('pattern'));
    expect(patterns).toHaveLength(2);
    const [first, second] = patterns.map((pattern) => pattern.id);
    expect(first).not.toBe(second);
    for (const pattern of patterns) {
      const svg = pattern.closest('svg')!;
      expect(svg.querySelector(`rect[fill="url(#${pattern.id})"]`)).toBeTruthy();
    }
  });
});
