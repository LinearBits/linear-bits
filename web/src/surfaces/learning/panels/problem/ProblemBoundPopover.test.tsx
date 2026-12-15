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

  it('opens the compact bound popover on hover with SVG icons, Scale & Meter tab, and hover-switched 3 Languages tab', () => {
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
    expect(within(dialog).getByText('Value Range Bound')).toBeTruthy();
    expect(within(dialog).getByText('[−1,000,000,000, 1,000,000,000]')).toBeTruthy();
    expect(within(dialog).getByText('31 bits (signed)')).toBeTruthy();

    // Check custom SVG language emblems exist
    expect(dialog.querySelector('[data-lang-icon="java"]')).toBeTruthy();
    expect(dialog.querySelector('[data-lang-icon="go"]')).toBeTruthy();
    expect(dialog.querySelector('[data-lang-icon="python"]')).toBeTruthy();

    // Check Sense of Scale cards & Bit-Width meter on default Scale & Meter tab
    expect(within(dialog).getByText('Single Value')).toBeTruthy();
    expect(within(dialog).getByText('Sum Σ (n=10⁵ (100K))')).toBeTruthy();
    expect(within(dialog).getByText('Product (x × y)')).toBeTruthy();
    expect(within(dialog).getByText('Bit-Width & Overflow Scale')).toBeTruthy();
    expect(within(dialog).getAllByText('Overflows 32b → 64-bit').length).toBeGreaterThanOrEqual(2);

    // Quick 3-language summary pills are visible on the Scale & Meter tab
    expect(within(dialog).getByText('Use long for Σ / ×')).toBeTruthy();
    expect(within(dialog).getByText('int64 for Σ / ×')).toBeTruthy();
    expect(within(dialog).getByText('Auto BigInt (No overflow)')).toBeTruthy();

    // Hover the "3 Languages" mode tab — switches automatically on hover
    const langModeTab = within(dialog).getByRole('tab', { name: /3 Languages/i });
    fireEvent.mouseEnter(langModeTab);
    expect(langModeTab.getAttribute('aria-selected')).toBe('true');
    expect(dialog.querySelectorAll('.problem-bound-lang-card')).toHaveLength(3);

    // Hover the "Go" language sub-tab — switches to single-language spotlight on hover
    const goSubTab = within(dialog).getByRole('tab', { name: 'Go' });
    fireEvent.mouseEnter(goSubTab);
    expect(goSubTab.getAttribute('aria-selected')).toBe('true');
    const singleCards = dialog.querySelectorAll('.problem-bound-lang-card');
    expect(singleCards).toHaveLength(1);
    expect(singleCards[0]?.getAttribute('data-lang')).toBe('go');
    expect(within(dialog).getByText('math.MaxInt64')).toBeTruthy();
  });

  it('orders the active studio language first and marks it active in the 3 Languages tab', () => {
    setProgrammingLanguage('go');
    render(
      <ul>
        <ProblemBoundChip constraint="1 ≤ n ≤ 10⁴" allConstraints={['1 ≤ n ≤ 10⁴']} />
      </ul>,
    );

    const chip = screen.getByText('1 ≤ n ≤ 10⁴').closest('li')!;
    fireEvent.mouseEnter(chip);

    const dialog = screen.getByRole('dialog', { name: 'Integer limits for 1 ≤ n ≤ 10⁴' });
    fireEvent.mouseEnter(within(dialog).getByRole('tab', { name: /3 Languages/i }));

    const cards = dialog.querySelectorAll('.problem-bound-lang-card');
    expect(cards).toHaveLength(3);
    expect(cards[0]?.getAttribute('data-lang')).toBe('go');
    expect(cards[0]?.getAttribute('data-active')).toBe('true');
    // All 3 cards render their full gotcha text even in "All 3" view
    expect(dialog.querySelectorAll('.problem-bound-lang-card__gotcha')).toHaveLength(3);
  });

  it('positions the popover to the right side of the bound chip and vertically clamps so the full dialog is visible', () => {
    const rightSide = computeBoundPopoverStyle({
      anchor: { left: 40, right: 200, top: 620, bottom: 648 },
      panelWidth: 432,
      panelHeight: 380,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    // Placed to the right of anchor.right (200 + 10 = 210)
    expect(rightSide.left).toBe(210);
    // Clamped vertically so the entire 380px dialog fits inside the 800px viewport (800 - 380 - 10 = 410)
    expect(rightSide.top).toBe(410);
    expect(rightSide.maxHeight).toBe(380);

    // Falls back to the left side when the trigger is near the right edge of the viewport
    const leftFallback = computeBoundPopoverStyle({
      anchor: { left: 980, right: 1120, top: 120, bottom: 148 },
      panelWidth: 432,
      panelHeight: 340,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(leftFallback.left).toBe(980 - 432 - 10);
    expect(leftFallback.top).toBe(112);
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
