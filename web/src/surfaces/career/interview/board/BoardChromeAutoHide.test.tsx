/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BoardChromeAutoHide, BoardChromeToggle } from './BoardChromeAutoHide';

const media = vi.hoisted(() => ({ hover: true }));
vi.mock('@/lib/utils/useMediaQuery', () => ({ useMediaQuery: () => media.hover }));
vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function Chrome() {
  return (
    <div>
      <header className="app-header">
        <button tabIndex={0} type="button">
          Profile
        </button>
      </header>
      <div className="interview-studio-transport">
        <button tabIndex={0} type="button" aria-expanded="false">
          More
        </button>
      </div>
    </div>
  );
}

beforeEach(() => {
  media.hover = true;
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const chrome = () => document.documentElement.dataset.boardChrome;

describe('BoardChromeAutoHide', () => {
  it('tucks the bars away and brings them back from the top edge', () => {
    const { container } = render(
      <>
        <Chrome />
        <BoardChromeAutoHide enabled />
      </>,
    );
    expect(chrome()).toBe('hidden');
    fireEvent.pointerEnter(container.querySelector('.board-chrome-reveal')!);
    act(() => vi.advanceTimersByTime(200));
    expect(chrome()).toBe('shown');
  });

  it('slides away once the pointer leaves for the board, unless a menu in them is open', () => {
    const { container } = render(
      <>
        <Chrome />
        <BoardChromeAutoHide enabled />
      </>,
    );
    fireEvent.pointerEnter(container.querySelector('.board-chrome-reveal')!);
    act(() => vi.advanceTimersByTime(200));
    screen.getByRole('button', { name: 'More' }).setAttribute('aria-expanded', 'true');
    fireEvent.pointerMove(window, { clientY: 600 });
    act(() => vi.advanceTimersByTime(500));
    expect(chrome()).toBe('shown');

    screen.getByRole('button', { name: 'More' }).setAttribute('aria-expanded', 'false');
    fireEvent.pointerMove(window, { clientY: 600 });
    act(() => vi.advanceTimersByTime(500));
    expect(chrome()).toBe('hidden');
  });

  it('needs a short dwell at the top edge, and hints once where the bars went', () => {
    const { container } = render(
      <>
        <Chrome />
        <BoardChromeAutoHide enabled />
      </>,
    );
    expect(screen.getByRole('status').textContent).toMatch(/Top bars tucked away/);
    const zone = container.querySelector('.board-chrome-reveal')!;
    fireEvent.pointerEnter(zone);
    fireEvent.pointerLeave(zone);
    act(() => vi.advanceTimersByTime(200));
    expect(chrome()).toBe('hidden');
    cleanup();
    render(<BoardChromeAutoHide enabled />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the bars when focus moves into them', () => {
    render(
      <>
        <Chrome />
        <BoardChromeAutoHide enabled />
      </>,
    );
    act(() => screen.getByRole('button', { name: 'Profile' }).focus());
    expect(chrome()).toBe('shown');
  });

  it('reserves the space between the board frame and the revealed bars', () => {
    const { container } = render(
      <>
        <Chrome />
        <div className="app-tab-strip" />
        <div className="board-frame">
          <div className="idea-board" />
        </div>
        <BoardChromeAutoHide enabled />
      </>,
    );
    const header = container.querySelector<HTMLElement>('.app-header')!;
    const tabs = container.querySelector<HTMLElement>('.app-tab-strip')!;
    const transport = container.querySelector<HTMLElement>('.interview-studio-transport')!;
    const frame = container.querySelector<HTMLElement>('.board-frame')!;
    Object.defineProperty(header.parentElement!, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ top: 8 }),
    });
    Object.defineProperty(frame, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ top: 24 }),
    });
    for (const [element, height] of [
      [header, 52],
      [tabs, 26],
      [transport, 48],
    ] as const) {
      Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
    }
    fireEvent(window, new Event('resize'));
    expect(document.documentElement.style.getPropertyValue('--board-chrome-clearance')).toBe(
      '110px',
    );
    fireEvent.pointerEnter(container.querySelector('.board-chrome-reveal')!);
    act(() => vi.advanceTimersByTime(200));
    expect(chrome()).toBe('shown');
  });

  it('leaves the page alone when off, or for pointers that cannot hover', () => {
    const { unmount } = render(<BoardChromeAutoHide enabled={false} />);
    expect(chrome()).toBeUndefined();
    unmount();
    media.hover = false;
    render(<BoardChromeAutoHide enabled />);
    expect(chrome()).toBeUndefined();
  });

  it('cleans up when the board goes away', () => {
    const { unmount } = render(<BoardChromeAutoHide enabled />);
    unmount();
    expect(chrome()).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue('--board-chrome-top')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--board-chrome-clearance')).toBe('');
  });
});

describe('BoardChromeToggle', () => {
  it('remembers the choice', () => {
    render(<BoardChromeToggle />);
    const toggle = screen.getByRole('button', { name: 'Auto-hide top bars' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(localStorage.getItem('linear-pad:board-chrome-autohide')).toBe('off');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });
});
