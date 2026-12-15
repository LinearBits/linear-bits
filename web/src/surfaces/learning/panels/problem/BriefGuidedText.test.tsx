/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BriefGuidedText } from './BriefGuidedText';

afterEach(() => {
  cleanup();
});

describe('BriefGuidedText', () => {
  it('renders plain pictograph prose when guided is off', () => {
    render(
      <BriefGuidedText
        text="Find the target in a sorted array."
        pointIndex={0}
        guided={false}
        marks={new Set()}
        onToggle={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText(/Find the target/i)).toBeTruthy();
  });

  it('shows saved Coach marks separately from manual circles and hides them without erasing circles', () => {
    const props = {
      text: 'Find the duplicated value.',
      pointIndex: 0,
      marks: new Set(['0:2']),
      onToggle: vi.fn(),
    };
    const { rerender } = render(<BriefGuidedText {...props} guided coachKeys={new Set(['0:3'])} />);
    expect(screen.getByRole('button', { name: 'duplicated', pressed: true })).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'value' })
        .classList.contains('brief-guided-word--coach-highlight'),
    ).toBe(true);

    rerender(<BriefGuidedText {...props} guided coachKeys={new Set()} />);
    expect(screen.getByRole('button', { name: 'duplicated', pressed: true })).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'value' })
        .classList.contains('brief-guided-word--coach-highlight'),
    ).toBe(false);

    rerender(<BriefGuidedText {...props} guided={false} coachKeys={new Set(['0:3'])} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('value').closest('mark')).toBeTruthy();
  });

  it('renders clickable words with SVG scratch rings and toggles marks', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <BriefGuidedText
        text="Find the duplicated value."
        pointIndex={0}
        guided
        marks={new Set()}
        onToggle={onToggle}
      />,
    );

    const word = screen.getByRole('button', { name: 'duplicated' });
    expect(word.classList.contains('brief-guided-word')).toBe(true);
    expect(word.classList.contains('nodrag')).toBe(true);
    expect(word.classList.contains('nopan')).toBe(true);
    expect(word.classList.contains('brief-guided-word--circled')).toBe(false);
    expect(word.getAttribute('data-ring-variant')).toMatch(/^[0-3]$/);
    expect(word.querySelector('.brief-guided-word__ring')).toBeNull();

    fireEvent.click(word);
    expect(onToggle).toHaveBeenCalledWith('0:2');

    rerender(
      <BriefGuidedText
        text="Find the duplicated value."
        pointIndex={0}
        guided
        marks={new Set(['0:2'])}
        onToggle={onToggle}
        seedKeys={new Set(['0:2'])}
      />,
    );
    const circled = screen.getByRole('button', { name: 'duplicated', pressed: true });
    expect(circled.classList.contains('brief-guided-word--circled')).toBe(true);
    const ring = circled.querySelector('.brief-guided-word__ring');
    expect(ring?.tagName.toLowerCase()).toBe('svg');
    expect(ring?.getAttribute('preserveAspectRatio')).toBe('none');
    expect(ring?.querySelector('.brief-guided-word__ring-oval')).toBeTruthy();
    expect(ring?.querySelector('.brief-guided-word__ring-tick')).toBeTruthy();
  });

  it('marks unseeded important words with a soft seed affordance when removed', () => {
    render(
      <BriefGuidedText
        text="Find the duplicated value."
        pointIndex={0}
        guided
        marks={new Set()}
        onToggle={vi.fn()}
        seedKeys={new Set(['0:2'])}
      />,
    );
    const word = screen.getByRole('button', { name: 'duplicated' });
    expect(word.classList.contains('brief-guided-word--seed')).toBe(true);
  });

  it('moves focus between guided words with arrow keys', () => {
    render(
      <div className="problem-brief-guided" data-guided="true">
        <BriefGuidedText
          text="Find the duplicated value."
          pointIndex={0}
          guided
          marks={new Set()}
          onToggle={vi.fn()}
        />
      </div>,
    );
    const first = screen.getByRole('button', { name: 'Find' });
    const second = screen.getByRole('button', { name: 'the' });
    const last = screen.getByRole('button', { name: 'value' });
    expect(screen.getAllByRole('button').filter((word) => word.tabIndex === 0)).toEqual([first]);
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(second);
    expect(screen.getAllByRole('button').filter((word) => word.tabIndex === 0)).toEqual([second]);
    fireEvent.keyDown(second, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'End' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Home' });
    expect(document.activeElement).toBe(first);
  });

  it('keeps one Tab stop in each guided passage', () => {
    render(
      <div className="problem-brief-guided" data-guided="true">
        <BriefGuidedText
          text="Find the pair."
          pointIndex={0}
          guided
          marks={new Set()}
          onToggle={vi.fn()}
        />
        <BriefGuidedText
          text="Return the indices."
          pointIndex={1}
          guided
          marks={new Set()}
          onToggle={vi.fn()}
        />
      </div>,
    );
    expect(screen.getAllByRole('button').filter((word) => word.tabIndex === 0)).toHaveLength(2);
  });

  it('treats bound chips as a single markable unit', () => {
    const onToggle = vi.fn();
    render(
      <BriefGuidedText
        text="1 <= n <= 10^5"
        pointIndex={1}
        guided
        marks={new Set(['1:0'])}
        onToggle={onToggle}
        asChip
        chipIndex={0}
      />,
    );
    const chip = screen.getByRole('button', { pressed: true });
    expect(chip.classList.contains('brief-guided-word--chip')).toBe(true);
    expect(chip.classList.contains('brief-guided-word--mono')).toBe(true);
    expect(chip.querySelector('svg.brief-guided-word__ring')).toBeTruthy();
    fireEvent.click(chip);
    expect(onToggle).toHaveBeenCalledWith('1:0');
  });
});
