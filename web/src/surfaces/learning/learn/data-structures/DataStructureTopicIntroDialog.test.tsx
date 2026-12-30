/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS,
  DataStructureTopicIntroDialog,
  requestDataStructureTopicIntro,
} from './DataStructureTopicIntroDialog';

const NOW = 1_786_634_400_000;
const ARRAY_POSTER = catalogAssetUrl('memory-scenes/data-structures-cabin/array.webp');
const ARRAY_VIDEO = catalogAssetUrl('memory-scenes/data-structures-cabin/array.mp4');
const STRING_VIDEO = catalogAssetUrl('memory-scenes/data-structures-cabin/string.mp4');
const STACK_VIDEO = catalogAssetUrl('memory-scenes/data-structures-cabin/stack.mp4');
const DATABASE_POSTER = catalogAssetUrl('memory-scenes/data-structures-cabin/database.webp');
const DATABASE_VIDEO = catalogAssetUrl('memory-scenes/data-structures-cabin/database.mp4');
const TRIES_VIDEO = catalogAssetUrl('memory-scenes/data-structures-cabin/tries.mp4');
const BACKTRACKING_POSTER = catalogAssetUrl('memory-scenes/algorithms-house/backtracking.webp');
const BACKTRACKING_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/backtracking.mp4');
const DYNAMIC_PROGRAMMING_VIDEO = catalogAssetUrl(
  'memory-scenes/algorithms-house/dynamic-programming.mp4',
);
const GREEDY_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/greedy.mp4');
const SLIDING_WINDOW_VIDEO = catalogAssetUrl(
  'memory-scenes/algorithms-house/sliding-window-intro.mp4',
);
const MATH_POSTER = catalogAssetUrl('memory-scenes/algorithms-house/math.webp');
const MATH_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/math.mp4');
const INTERVALS_POSTER = catalogAssetUrl('memory-scenes/algorithms-house/intervals.webp');
const INTERVALS_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/intervals.mp4');
const ALGORITHMS_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/algorithms.mp4');
const DESIGN_VIDEO = catalogAssetUrl('memory-scenes/design/design.mp4');
const GRAPHS_POSTER = catalogAssetUrl('memory-scenes/algorithms-house/graphs.webp');
const GRAPHS_VIDEO = catalogAssetUrl('memory-scenes/algorithms-house/graphs.mp4');
const BINARY_SEARCH_VIDEO = catalogAssetUrl(
  'memory-scenes/algorithms-house/binary-search-intro.mp4',
);
const GO_VIDEO = catalogAssetUrl('memory-scenes/micro-coding/golang-tiny.mp4');
const JAVA_VIDEO = catalogAssetUrl('memory-scenes/micro-coding/java-micro-coding.mp4');
const PYTHON_VIDEO = catalogAssetUrl('memory-scenes/micro-coding/python-micro-coding.mp4');

/**
 * The room opens on its still; the video is what a press of play gets you.
 * Asserts both halves, since "shows the picture" and "can play the film" are
 * one contract from the viewer's side.
 */
function expectStillThenVideoOnPlay(label: string, src: string | null, poster?: string | null) {
  const play = screen.getByRole('button', { name: `Play ${label}` });
  expect(play.getAttribute('aria-pressed')).toBe('false');
  expect(play.querySelector('video')).toBeNull();
  const still = play.querySelector('img') as HTMLImageElement;
  expect(still).toBeTruthy();
  if (poster) expect(still.getAttribute('src')).toBe(poster);

  fireEvent.click(play);

  const toggle = screen.getByRole('button', { name: `Pause ${label}` });
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  const video = toggle.querySelector('video') as HTMLVideoElement;
  expect(video).toBeTruthy();
  expect(video.getAttribute('src')).toBe(src);
  expect(video.hasAttribute('muted')).toBe(true);
  expect(video.hasAttribute('autoplay')).toBe(true);
  expect(video.hasAttribute('loop')).toBe(true);
  expect(video.hasAttribute('playsinline')).toBe(true);
  if (poster) expect(video.getAttribute('poster')).toBe(poster);
  return video;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.style.overflow = '';
  vi.restoreAllMocks();
});

describe('DataStructureTopicIntroDialog', () => {
  it('opens on the Arrays still under Link Lincoln, with the video behind play', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('arrays');
    expect(dialog.getAttribute('data-scene-id')).toBe('array');
    expect(dialog.getAttribute('data-has-video')).toBe('true');
    expectStillThenVideoOnPlay('Link Lincoln in the Arrays memory room', ARRAY_VIDEO, ARRAY_POSTER);
  });

  it('uses the shared corner shell with expand and computer-fullscreen controls', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' });
    const scrim = screen.getByTestId('data-structure-topic-intro-scrim');
    expect(scrim.getAttribute('data-shell-variant')).toBe('corner');
    expect(scrim.getAttribute('data-shell-mode')).toBe('notice');
    expect(dialog.getAttribute('data-presentation')).toBe('compact');
    expect(
      screen.getByRole('button', { name: 'Use computer fullscreen' }).getAttribute('aria-pressed'),
    ).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));

    expect(dialog.getAttribute('data-presentation')).toBe('expanded');
    expect(scrim.getAttribute('data-shell-mode')).toBe('modal');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('button', { name: 'Return memory room to compact view' })).toBeTruthy();
  });

  it('keeps the canonical Strings room on remount instead of a gallery still', () => {
    const first = render(
      <DataStructureTopicIntroDialog courseId="strings" label="Strings" now={() => NOW} />,
    );
    expectStillThenVideoOnPlay('Buffer in the Strings memory room', STRING_VIDEO);

    first.unmount();
    render(<DataStructureTopicIntroDialog courseId="strings" label="Strings" now={() => NOW} />);
    expectStillThenVideoOnPlay('Buffer in the Strings memory room', STRING_VIDEO);
  });

  it('uses Leo with the ranking-hall video for Database', () => {
    render(<DataStructureTopicIntroDialog courseId="database" label="Database" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Leo memory room preview' });
    expect(dialog.getAttribute('data-scene-id')).toBe('database');
    expectStillThenVideoOnPlay('Leo in the Database memory room', DATABASE_VIDEO, DATABASE_POSTER);
  });

  it('shows Badger with the Tries video', () => {
    render(<DataStructureTopicIntroDialog courseId="tries" label="Tries" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Badger memory room preview' });
    expect(dialog.getAttribute('data-scene-id')).toBe('tries');
    expectStillThenVideoOnPlay('Badger in the Tries memory room', TRIES_VIDEO);
  });

  it('shows Professor Quest with the Backtracking video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="backtracking"
        label="Backtracking"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Professor Quest memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('backtracking');
    expectStillThenVideoOnPlay(
      'Professor Quest in the Backtracking memory room',
      BACKTRACKING_VIDEO,
      BACKTRACKING_POSTER,
    );
  });

  it('shows Leo with the Dynamic Programming video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="dynamic-programming"
        label="Dynamic Programming"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Leo memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('dynamic-programming');
    expectStillThenVideoOnPlay(
      'Leo in the Dynamic Programming memory room',
      DYNAMIC_PROGRAMMING_VIDEO,
    );
  });

  it('shows Badger with the Greedy video', () => {
    render(<DataStructureTopicIntroDialog courseId="greedy" label="Greedy" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Badger memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('greedy');
    expectStillThenVideoOnPlay('Badger in the Greedy memory room', GREEDY_VIDEO);
  });

  it('shows Tya with the Sliding Window video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="sliding-window"
        label="Sliding Window"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Tya memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('sliding-window');
    expectStillThenVideoOnPlay('Tya in the Sliding Window memory room', SLIDING_WINDOW_VIDEO);
  });

  it('shows Bitty with the Math video', () => {
    render(<DataStructureTopicIntroDialog courseId="math" label="Math" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Bitty memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('math');
    expect(dialog.getAttribute('data-scene-id')).toBe('math');
    expectStillThenVideoOnPlay('Bitty in the Math memory room', MATH_VIDEO, MATH_POSTER);
  });

  it('shows Link Lincoln with the Intervals video', () => {
    render(
      <DataStructureTopicIntroDialog courseId="intervals" label="Intervals" now={() => NOW} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('intervals');
    expect(dialog.getAttribute('data-scene-id')).toBe('intervals');
    expectStillThenVideoOnPlay(
      'Link Lincoln in the Intervals memory room',
      INTERVALS_VIDEO,
      INTERVALS_POSTER,
    );
  });

  it('shows Oak with the Algorithms video', () => {
    render(
      <DataStructureTopicIntroDialog courseId="algorithms" label="Algorithms" now={() => NOW} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Oak memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('algorithms');
    expectStillThenVideoOnPlay('Oak in the Algorithms memory room', ALGORITHMS_VIDEO);
  });

  it('shows Professor Quest with the Design video', () => {
    render(<DataStructureTopicIntroDialog courseId="design" label="Design" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Professor Quest memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('design');
    expectStillThenVideoOnPlay('Professor Quest in the Design memory room', DESIGN_VIDEO);
  });

  it('shows Link Lincoln with the Graphs video', () => {
    render(<DataStructureTopicIntroDialog courseId="graphs" label="Graphs" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('graphs');
    expectStillThenVideoOnPlay(
      'Link Lincoln in the Graphs memory room',
      GRAPHS_VIDEO,
      GRAPHS_POSTER,
    );
  });

  it('shows H with the Binary Search video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="binary-search"
        label="Binary Search"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'H memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('binary-search');
    expectStillThenVideoOnPlay('H in the Binary Search memory room', BINARY_SEARCH_VIDEO);
  });

  it('titles Stacks & Queues with Tya and uses the stack video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="stacks-queues"
        label="Stacks & Queues"
        now={() => NOW}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Tya memory room preview' })).toBeTruthy();
    expectStillThenVideoOnPlay('Tya in the Stacks & Queues memory room', STACK_VIDEO);
  });

  it('snoozes the topic for a day when the card is closed deliberately', () => {
    const key = STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL('arrays');
    const view = render(
      <DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close Link Lincoln memory room' }));

    expect(localStorage.getItem(key)).toBe(String(NOW + DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS));
    expect(screen.queryByRole('dialog')).toBeNull();

    view.unmount();
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW + 1} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not snooze when the card is put away by a click elsewhere on the page', () => {
    const key = STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL('arrays');
    const view = render(
      <DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />,
    );

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();

    view.unmount();
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW + 1} />);
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();
  });

  it('falls back to the still when the viewer prefers reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('prefers-reduced-motion'),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    expect(
      screen
        .getByRole('img', { name: 'Link Lincoln in the Arrays memory room' })
        .getAttribute('src'),
    ).toBe(ARRAY_POSTER);
    expect(screen.queryByLabelText('Link Lincoln in the Arrays memory room')?.tagName).not.toBe(
      'VIDEO',
    );
  });

  it('stops a playing preview when reduced motion is enabled and waits for a new Play', () => {
    const query = Object.assign(new EventTarget(), {
      matches: false,
      media: '(prefers-reduced-motion: reduce)',
    });
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (value) =>
        (value === query.media ? query : { matches: false, media: value }) as MediaQueryList,
    );
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const label = 'Link Lincoln in the Arrays memory room';
    fireEvent.click(screen.getByRole('button', { name: `Play ${label}` }));
    expect(screen.getByRole('dialog').querySelector('video')).toBeTruthy();

    act(() => {
      query.matches = true;
      query.dispatchEvent(new Event('change'));
    });
    expect(screen.getByRole('dialog').querySelector('video')).toBeNull();
    expect(screen.getByRole('img', { name: label }).getAttribute('src')).toBe(ARRAY_POSTER);

    act(() => {
      query.matches = false;
      query.dispatchEvent(new Event('change'));
    });
    expect(screen.getByRole('button', { name: `Play ${label}` })).toBeTruthy();
    expect(screen.getByRole('dialog').querySelector('video')).toBeNull();
  });

  it('returns to the still and enables Play when the browser rejects playback', async () => {
    const playback = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValueOnce(new DOMException('Playback blocked', 'NotAllowedError'));
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const name = 'Play Link Lincoln in the Arrays memory room';
    fireEvent.click(screen.getByRole('button', { name }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name }).querySelector('img')).toBeTruthy(),
    );
    expect(playback).toHaveBeenCalled();
    expect(screen.getByRole('dialog').querySelector('video')).toBeNull();
  });

  it('returns to the still on pause and plays again on the next press', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    const play = screen.getByRole('button', {
      name: 'Play Link Lincoln in the Arrays memory room',
    });
    fireEvent.click(play);

    const pause = screen.getByRole('button', {
      name: 'Pause Link Lincoln in the Arrays memory room',
    });
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(pause);

    const stopped = screen.getByRole('button', {
      name: 'Play Link Lincoln in the Arrays memory room',
    });
    expect(stopped.getAttribute('aria-pressed')).toBe('false');
    expect(stopped.querySelector('video')).toBeNull();
    expect(stopped.querySelector('img')?.getAttribute('src')).toBe(ARRAY_POSTER);

    fireEvent.error(stopped.querySelector('img')!);
    expect(stopped.querySelector('.data-structure-topic-intro__media-fallback')?.textContent).toBe(
      'Link Lincoln',
    );
  });

  it('resumes a paused preview, supports slower playback and restarts without autoplaying the still', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const label = 'Link Lincoln in the Arrays memory room';
    fireEvent.click(screen.getByRole('button', { name: `Play ${label}` }));
    const video = screen.getByRole('dialog').querySelector('video')!;
    Object.defineProperty(video, 'duration', { value: 12 });
    fireEvent.loadedMetadata(video);
    video.currentTime = 4;
    fireEvent.timeUpdate(video);
    fireEvent.click(screen.getByRole('button', { name: `Pause ${label}` }));
    expect(video.style.display).toBe('none');
    expect(video.paused).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: `Play ${label}` }));
    expect(screen.getByRole('dialog').querySelector('video')).toBe(video);
    expect(video.currentTime).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: '0.75×' }));
    expect(video.playbackRate).toBe(0.75);
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(screen.getByRole('dialog').querySelector('video')?.currentTime).toBe(0);
  });

  it('swaps a failed video for the still, then the character-name fallback', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Play Link Lincoln in the Arrays memory room' }),
    );
    const video = screen
      .getByRole('button', { name: 'Pause Link Lincoln in the Arrays memory room' })
      .querySelector('video');
    expect(video).toBeTruthy();
    fireEvent.error(video!);
    expect(
      screen
        .getByRole('img', { name: 'Link Lincoln in the Arrays memory room' })
        .getAttribute('src'),
    ).toBe(ARRAY_POSTER);

    fireEvent.error(screen.getByRole('img', { name: 'Link Lincoln in the Arrays memory room' }));
    const fallback = screen.getByRole('img', { name: 'Link Lincoln in the Arrays memory room' });
    expect(fallback.tagName).toBe('P');
    expect(fallback.textContent).toBe('Link Lincoln');
  });

  it('lets the learner retry a failed preview without leaving the topic', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const label = 'Link Lincoln in the Arrays memory room';
    fireEvent.click(screen.getByRole('button', { name: `Play ${label}` }));
    fireEvent.error(screen.getByRole('dialog').querySelector('video')!);
    fireEvent.error(screen.getByRole('img', { name: label }));

    fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));

    const play = screen.getByRole('button', { name: `Play ${label}` });
    expect(play.querySelector('img')?.getAttribute('src')).toBe(ARRAY_POSTER);
    fireEvent.click(play);
    expect(screen.getByRole('dialog').querySelector('video')?.getAttribute('src')).toBe(
      ARRAY_VIDEO,
    );
  });

  it('reopens after 24 hours and does not snooze another topic', () => {
    localStorage.setItem(
      STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL('arrays'),
      String(NOW + DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS),
    );

    const view = render(
      <DataStructureTopicIntroDialog
        courseId="arrays"
        label="Arrays"
        now={() => NOW + DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS + 1}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();

    view.unmount();
    render(<DataStructureTopicIntroDialog courseId="strings" label="Strings" now={() => NOW} />);
    expect(screen.getByRole('dialog', { name: 'Buffer memory room preview' })).toBeTruthy();
  });

  it('shows Gopher with the Go video', () => {
    render(
      <DataStructureTopicIntroDialog courseId="golang-tiny" label="Go (Micro)" now={() => NOW} />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Gopher memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('golang-tiny');
    expectStillThenVideoOnPlay('Gopher in the Go (Micro) memory room', GO_VIDEO);
  });

  it('shows Buffer with the Java video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="java-micro-coding"
        label="Java (Micro)"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Buffer memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('java-micro-coding');
    expectStillThenVideoOnPlay('Buffer in the Java (Micro) memory room', JAVA_VIDEO);
  });

  it('shows Buffer with the Python video', () => {
    render(
      <DataStructureTopicIntroDialog
        courseId="python-micro-coding"
        label="Python (Micro)"
        now={() => NOW}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Buffer memory room preview' });
    expect(dialog.getAttribute('data-course-id')).toBe('python-micro-coding');
    expectStillThenVideoOnPlay('Buffer in the Python (Micro) memory room', PYTHON_VIDEO);
  });

  it('stays absent for unrelated courses and closes with Escape', () => {
    const view = render(
      <DataStructureTopicIntroDialog courseId="interview-prep" label="Interview" now={() => NOW} />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    view.rerender(
      <DataStructureTopicIntroDialog courseId="matrices" label="Matrices" now={() => NOW} />,
    );
    expect(screen.getByRole('dialog', { name: 'Ben memory room preview' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('consumes Escape before the underlying course map can navigate', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const navigateBack = vi.fn();
    const boardKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) navigateBack();
    };
    window.addEventListener('keydown', boardKey);
    try {
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(navigateBack).not.toHaveBeenCalled();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(navigateBack).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener('keydown', boardKey);
    }
  });

  it('leaves the page visible and closes from an outside click', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);

    const dialog = screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' });
    expect(dialog.getAttribute('aria-modal')).toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(false);
    expect(document.documentElement.style.overflow).toBe('');
    expect(
      screen
        .getByTestId('data-structure-topic-intro-scrim')
        .classList.contains('data-structure-topic-intro__scrim'),
    ).toBe(true);

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays closed after a blocking modal suppresses the automatic preview', () => {
    const view = render(
      <DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} suppressed />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    view.rerender(
      <DataStructureTopicIntroDialog
        courseId="arrays"
        label="Arrays"
        now={() => NOW}
        suppressed={false}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => {
      requestDataStructureTopicIntro('arrays');
    });
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();
  });

  it('does not dismiss when a topic picker is pressed', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();

    const picker = document.createElement('button');
    picker.setAttribute('data-ds-topic-intro-pick', '');
    document.body.append(picker);
    fireEvent.pointerDown(picker);
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();
    picker.remove();
  });

  it('reopens on an explicit same-topic request and clears a Hide-it-today snooze', () => {
    const key = STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL('arrays');
    localStorage.setItem(key, String(NOW + DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS));

    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => {
      requestDataStructureTopicIntro('arrays');
    });
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();
    expect(localStorage.getItem(key)).toBeNull();

    act(() => {
      requestDataStructureTopicIntro('strings');
    });
    expect(screen.getByRole('dialog', { name: 'Link Lincoln memory room preview' })).toBeTruthy();
  });

  it('leaves a playing video alone when the active topic is selected again', () => {
    render(<DataStructureTopicIntroDialog courseId="arrays" label="Arrays" now={() => NOW} />);
    const play = screen.getByRole('button', {
      name: 'Play Link Lincoln in the Arrays memory room',
    });
    fireEvent.click(play);
    expect(play.getAttribute('aria-pressed')).toBe('true');

    act(() => {
      requestDataStructureTopicIntro('arrays');
    });

    expect(
      screen
        .getByRole('button', { name: 'Pause Link Lincoln in the Arrays memory room' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
