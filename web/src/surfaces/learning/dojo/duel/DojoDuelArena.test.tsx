/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { memoryTopic } from '@/lib/memory/memoryLanguage';
import { DUEL_ROOM_CTA_HREF, DUEL_ROUNDS, DojoDuelArena } from './DojoDuelArena';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('DojoDuelArena', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    setVisibility('visible');
    window.history.replaceState(null, '', '/');
  });

  it('stops the clock and the bot while the tab is hidden', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    render(<DojoDuelArena />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('28s')).toBeTruthy();
    expect(screen.getByText('150 pts')).toBeTruthy();

    act(() => setVisibility('hidden'));
    act(() => {
      vi.advanceTimersByTime(40000);
    });
    expect(screen.getByText('28s')).toBeTruthy();
    expect(screen.getByText('150 pts')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Rematch/i })).toBeNull();

    act(() => setVisibility('visible'));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('27s')).toBeTruthy();
    random.mockRestore();
  });

  it('freezes answers and the clock while paused, then reviews each missed pattern once', () => {
    render(<DojoDuelArena />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.keyDown(window, { key: 'b' });
    act(() => vi.advanceTimersByTime(30000));
    expect(screen.getByText('30s')).toBeTruthy();
    expect(screen.queryByText(DUEL_ROUNDS[0]!.prompt)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.keyDown(window, { key: 'a' });
    fireEvent.keyDown(window, { key: 'a' });
    act(() => vi.advanceTimersByTime(30000));
    expect(screen.getByText('2 answered · 50% correct')).toBeTruthy();
    expect(screen.getByText('Two Pointers')).toBeTruthy();
    expect(screen.getByText('right--')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Rematch/ }));
    expect(screen.queryByText('Review missed questions')).toBeNull();
  });

  it('answers from the keyboard without a focused choice button', () => {
    render(<DojoDuelArena />);
    const round = DUEL_ROUNDS[0]!;
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: round.correctChoice === 'A' ? 'a' : 'b' });
    expect(screen.getByText('100 pts')).toBeTruthy();
    expect(screen.getByText('1x Combo')).toBeTruthy();
  });

  it('keeps part-seconds played across quick tab switches', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    render(<DojoDuelArena />);

    // Five 600ms stretches of play, each cut short by the tab hiding.
    for (let i = 0; i < 5; i += 1) {
      act(() => {
        vi.advanceTimersByTime(600);
      });
      act(() => setVisibility('hidden'));
      act(() => setVisibility('visible'));
    }
    act(() => {
      vi.advanceTimersByTime(250);
    });

    // 3.25s played: the clock and the bot both moved on three whole seconds.
    expect(screen.getByText('27s')).toBeTruthy();
    expect(screen.getByText('225 pts')).toBeTruthy();
    random.mockRestore();
  });

  it('says it is solo play against a bot and never shows a score from the URL', () => {
    window.history.replaceState(null, '', '/dojo/duel?score=99999');
    render(<DojoDuelArena />);

    expect(screen.getByText(/Solo practice against a bot/i)).toBeTruthy();
    expect(screen.getByText('Practice Bot')).toBeTruthy();
    expect(screen.queryByText(/peer/i)).toBeNull();
    expect(screen.queryByText(/99999/)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(31000);
    });
    expect(screen.queryByText(/peer/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /challenge/i })).toBeNull();
  });

  it('offers the free room after a duel, keeping the duel as its source', () => {
    render(<DojoDuelArena />);
    act(() => {
      vi.advanceTimersByTime(31000);
    });
    const cta = screen.getByRole('link', { name: 'Walk your first memory room free' });
    const href = cta.getAttribute('href') ?? '';
    // `/start` only forwards to the free room now and drops every parameter;
    // nothing ever read `pace=sprint`.
    expect(href).toBe(DUEL_ROOM_CTA_HREF);
    expect(href).not.toContain('/start');
    expect(href).not.toContain('pace=');
    expect(new URL(href, 'https://x.test').searchParams.get('ref')).toBe('dojo_duel');
    expect(screen.queryByText(/14-Day/)).toBeNull();
  });

  it('renders duel arena with initial scores and first challenge', () => {
    render(<DojoDuelArena />);

    expect(screen.getByRole('heading', { name: 'Dojo Duel' })).toBeTruthy();
    expect(screen.getByText(/^You$/i)).toBeTruthy();
    expect(screen.getAllByText(/0 pts/i).length).toBe(2);
    expect(screen.getByText(/30s/i)).toBeTruthy();
    expect(screen.getByText(/Two Pointers Hall/i)).toBeTruthy();
  });

  it('names every round hall and guide from the memory-language registry', () => {
    const { container } = render(<DojoDuelArena />);
    // Two pointers: Link's hall, not a "Ness" bot or a balance scale.
    expect(screen.getByText(/Two Pointers Hall · Link/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/Ness|Guarantee|1:12/);
    for (const round of DUEL_ROUNDS) {
      const topic = memoryTopic(round.topicId)!;
      expect(round.guide, round.id).toBe(topic.guide);
      expect(round.roomName, round.id).toBe(topic.hall);
    }
  });

  it('labels consecutive wrong and right answers with the previous pattern and choice', () => {
    render(<DojoDuelArena />);
    expect(screen.queryByText(/Previous answer/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Option A left\+\+/i }));
    expect(screen.getByRole('heading', { name: /Minimum Window Substring/ })).toBeTruthy();
    expect(screen.getByText('Previous answer (Two Pointers, left++) ✗ Incorrect!')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByRole('heading', { name: /Next Greater Element/ })).toBeTruthy();
    expect(screen.getByText('Previous answer (Sliding Window, left++) ✓ Correct!')).toBeTruthy();
    expect(screen.queryByText(/Incorrect!/)).toBeNull();
  });

  it('awards score and increases combo on correct choice (Option B for two-pointers)', () => {
    render(<DojoDuelArena />);

    const choiceB = screen.getByRole('button', { name: /Option B right--/i });
    fireEvent.click(choiceB);

    expect(screen.getByText(/✓ Correct!/i)).toBeTruthy();
    expect(screen.getByText(/1x Combo/i)).toBeTruthy();
    expect(screen.getByText(/100 pts/i)).toBeTruthy();
  });

  it('resets combo on wrong choice', () => {
    render(<DojoDuelArena />);

    // Click Option A (wrong for first question)
    const choiceA = screen.getByRole('button', { name: /Option A left\+\+/i });
    fireEvent.click(choiceA);

    expect(screen.getByText(/✗ Incorrect!/i)).toBeTruthy();
    expect(screen.getByText(/0x Combo/i)).toBeTruthy();
  });

  it('calls a tied duel a draw, not a victory', () => {
    // The bot only scores on a roll above 0.45, so this one never does: 0 – 0.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<DojoDuelArena />);

    act(() => {
      vi.advanceTimersByTime(31000);
    });

    expect(screen.getByText(/Final Score: You 0 pts vs Bot 0 pts/i)).toBeTruthy();
    expect(screen.getByText(/Draw!/i)).toBeTruthy();
    expect(screen.queryByText(/Victory!/i)).toBeNull();
    random.mockRestore();
  });

  it('ends duel when time reaches 0 and allows rematch', () => {
    render(<DojoDuelArena />);

    // Advance timers by 30 seconds
    act(() => {
      vi.advanceTimersByTime(31000);
    });

    expect(screen.getByRole('button', { name: /Rematch/i })).toBeTruthy();

    const rematchBtn = screen.getByRole('button', { name: /Rematch/i });
    fireEvent.click(rematchBtn);

    // Back to active arena
    expect(screen.getByText(/30s/i)).toBeTruthy();
    expect(screen.getAllByText(/0 pts/i).length).toBe(2);
  });

  it('does not roll an extra bot score on the 1 -> 0 expiry tick', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    render(<DojoDuelArena />);

    // Advance 29s: 29 ticks where secondsLeft went 30->29 ... 2->1 (29 * 75 = 2175 pts).
    act(() => {
      vi.advanceTimersByTime(29000);
    });
    expect(screen.getByText('1s')).toBeTruthy();
    expect(screen.getByText('2175 pts')).toBeTruthy();

    // Advance the final 1s to 0s: the duel expires and must NOT roll bot points on the expiry tick.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText(/Final Score: You 0 pts vs Bot 2175 pts/i)).toBeTruthy();
    random.mockRestore();
  });
});
