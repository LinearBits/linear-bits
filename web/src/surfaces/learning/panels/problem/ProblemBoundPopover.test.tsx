// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { computeBoundPopoverStyle, ProblemBoundChip } from './ProblemBoundPopover';

describe('ProblemBoundPopover', () => {
  afterEach(() => {
    cleanup();
    setProgrammingLanguage('java');
  });

  it('opens the simplified bound popover on hover and drills into per-language specs', () => {
    const allConstraints = ['2 ≤ n ≤ 10⁵', '−10⁹ ≤ nums[i] ≤ 10⁹'];
    render(
      <ul>
        <ProblemBoundChip
          constraint="−10⁹ ≤ nums[i] ≤ 10⁹"
          allConstraints={allConstraints}
          className="problem-brief-bounds__chip"
        />
      </ul>,
    );

    const chip = screen.getByText('−10⁹ ≤ nums[i] ≤ 10⁹').closest('li')!;
    expect(chip.getAttribute('data-bound-interactive')).toBe('true');

    fireEvent.mouseEnter(chip);

    const dialog = screen.getByRole('dialog', {
      name: 'Integer limits for −10⁹ ≤ nums[i] ≤ 10⁹',
    });
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText('Value bound')).toBeTruthy();
    expect(within(dialog).getByText('[−1,000,000,000, 1,000,000,000]')).toBeTruthy();
    expect(within(dialog).getByText('31 bits (signed)')).toBeTruthy();

    // Custom SVG language emblems are present in the inline summary row
    expect(dialog.querySelector('[data-lang-icon="java"]')).toBeTruthy();
    expect(dialog.querySelector('[data-lang-icon="go"]')).toBeTruthy();
    expect(dialog.querySelector('[data-lang-icon="python"]')).toBeTruthy();

    // Value bounds skip the redundant stats strip — overflow scale is the single hero
    expect(within(dialog).queryByLabelText('Sense of scale')).toBeNull();
    expect(within(dialog).getByText('Single')).toBeTruthy();
    expect(within(dialog).getByText('Sum')).toBeTruthy();
    expect(within(dialog).getByText('Product')).toBeTruthy();
    expect(within(dialog).getByText('Overflow scale')).toBeTruthy();
    expect(within(dialog).getAllByText('→ 64b').length).toBeGreaterThanOrEqual(2);

    // Compact 3-language summary strip (no redundant tab bar)
    expect(within(dialog).queryByRole('tab', { name: /3 Languages/i })).toBeNull();
    expect(within(dialog).getByText('long for Σ/×')).toBeTruthy();
    expect(within(dialog).getByText('int64 for Σ/×')).toBeTruthy();
    expect(within(dialog).getByText('No overflow')).toBeTruthy();

    // Clicking a language opens the focused detail view
    fireEvent.click(dialog.querySelector('[data-quick-lang="go"]')!);
    expect(within(dialog).getByRole('button', { name: /Overview/i })).toBeTruthy();
    const goTab = within(dialog).getByRole('tab', { name: 'Go' });
    expect(goTab.getAttribute('aria-selected')).toBe('true');
    expect(dialog.querySelectorAll('.problem-bound-lang-card')).toHaveLength(1);
    expect(within(dialog).getByText('math.MaxInt64')).toBeTruthy();

    // Hovering another language tab switches detail spotlight immediately
    const javaTab = within(dialog).getByRole('tab', { name: 'Java' });
    fireEvent.mouseEnter(javaTab);
    expect(javaTab.getAttribute('aria-selected')).toBe('true');
    expect(within(dialog).getByText('Long.MAX_VALUE')).toBeTruthy();

    // Returning to Overview restores the compact summary and keeps the dialog mounted & open
    fireEvent.click(within(dialog).getByRole('button', { name: /Overview/i }));
    const reopened = screen.getByRole('dialog', {
      name: 'Integer limits for −10⁹ ≤ nums[i] ≤ 10⁹',
    });
    expect(within(reopened).getByText('Overflow scale')).toBeTruthy();
  });

  it('orders the active studio language first and marks it active in detail view', () => {
    setProgrammingLanguage('go');
    render(
      <ul>
        <ProblemBoundChip constraint="1 ≤ n ≤ 10⁴" allConstraints={['1 ≤ n ≤ 10⁴']} />
      </ul>,
    );

    const chip = screen.getByText('1 ≤ n ≤ 10⁴').closest('li')!;
    fireEvent.mouseEnter(chip);

    const dialog = screen.getByRole('dialog', { name: 'Integer limits for 1 ≤ n ≤ 10⁴' });
    const pills = dialog.querySelectorAll('[data-quick-lang]');
    expect(pills[0]?.getAttribute('data-quick-lang')).toBe('go');

    fireEvent.click(pills[0]!);
    const card = dialog.querySelector('.problem-bound-lang-card');
    expect(card?.getAttribute('data-lang')).toBe('go');
    expect(card?.getAttribute('data-active')).toBe('true');
    expect(dialog.querySelector('.problem-bound-lang-card__gotcha')).toBeTruthy();
  });

  it('positions the popover right/left with matching side metadata and clamps vertically', () => {
    const rightSide = computeBoundPopoverStyle({
      anchor: { left: 40, right: 200, top: 620, bottom: 648 },
      panelWidth: 376,
      panelHeight: 320,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(rightSide.side).toBe('right');
    expect(rightSide.left).toBe(210);
    expect(rightSide.top).toBe(470);
    expect(rightSide.maxHeight).toBe(320);

    const leftFallback = computeBoundPopoverStyle({
      anchor: { left: 980, right: 1120, top: 120, bottom: 148 },
      panelWidth: 376,
      panelHeight: 300,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(leftFallback.side).toBe('left');
    expect(leftFallback.left).toBe(980 - 376 - 10);
    expect(leftFallback.top).toBe(112);
  });

  it('renders clean size stats without duplicate parentheticals in the meter', () => {
    render(
      <ul>
        <ProblemBoundChip
          constraint="1 ≤ |ransom|, |magazine| ≤ 10⁵"
          allConstraints={['1 ≤ |ransom|, |magazine| ≤ 10⁵', 'a–z only']}
        />
      </ul>,
    );

    const chip = screen.getByText('1 ≤ |ransom|, |magazine| ≤ 10⁵').closest('li')!;
    fireEvent.mouseEnter(chip);
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByText('Size bound')).toBeTruthy();
    expect(within(dialog).getByText('100K')).toBeTruthy();
    expect(within(dialog).getByText('~391 KB')).toBeTruthy();
    expect(within(dialog).getByText('O(n log n)')).toBeTruthy();
    expect(within(dialog).getByText('n²')).toBeTruthy();
    expect(within(dialog).getByText('→ 64b')).toBeTruthy();
    expect(dialog.textContent).not.toContain('(100K)²');
  });

  it('renders charset bitmask register for alphabet bounds and skips popover for plain prose', () => {
    render(
      <ul>
        <ProblemBoundChip constraint="a–z only" />
        <ProblemBoundChip constraint="both arrays sorted ↑" />
      </ul>,
    );

    const azChip = screen.getByText('a–z only').closest('li')!;
    const sortedChip = screen.getByText('both arrays sorted ↑').closest('li')!;
    expect(azChip.getAttribute('data-bound-interactive')).toBe('true');
    expect(sortedChip.getAttribute('data-bound-interactive')).toBeNull();

    fireEvent.mouseEnter(azChip);
    const dialog = screen.getByRole('dialog', { name: 'Integer limits for a–z only' });
    expect(within(dialog).getByTestId('bound-charset-register')).toBeTruthy();
    expect(within(dialog).getByText('26 of 32 bits used (6 bits spare in int32)')).toBeTruthy();
  });

  it('pins on click and closes on Escape while respecting hasInteractiveChild in Guide mode', () => {
    const { rerender } = render(
      <ul>
        <ProblemBoundChip constraint="1 ≤ n ≤ 10⁵" />
      </ul>,
    );

    const chip = screen.getByText('1 ≤ n ≤ 10⁵').closest('li')!;
    fireEvent.click(chip);
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(chip, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    let childClicked = false;
    rerender(
      <ul>
        <ProblemBoundChip constraint="1 ≤ n ≤ 10⁵" hasInteractiveChild>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              childClicked = true;
            }}
          >
            1 ≤ n ≤ 10⁵
          </button>
        </ProblemBoundChip>
      </ul>,
    );

    const btn = screen.getByRole('button', { name: '1 ≤ n ≤ 10⁵' });
    fireEvent.mouseEnter(btn.closest('li')!);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(btn);
    expect(childClicked).toBe(true);
  });
});
