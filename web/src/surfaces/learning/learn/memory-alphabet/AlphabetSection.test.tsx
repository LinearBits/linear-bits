/** @vitest-environment happy-dom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { AlphabetSection } from './AlphabetSection';
import { NUMBER_PEGS } from './pegs';

function renderDeck() {
  const onSelect = vi.fn();
  render(
    <MemoryAlphabetLocaleProvider language="en">
      <AlphabetSection
        kind="number"
        title="Numbers 0–9"
        pegs={NUMBER_PEGS}
        allPegs={NUMBER_PEGS}
        choices={{}}
        chooseLabel="Choose a picture"
        chosenLabel="pictures chosen"
        pickerOpen={false}
        selectedId="n0"
        onSelect={onSelect}
        layout="stack"
      />
    </MemoryAlphabetLocaleProvider>,
  );
  return { onSelect };
}

describe('alphabet card stack', () => {
  it.each(['grid', 'stack'] as const)(
    'releases %s artwork while inactive and restores it on return',
    (layout) => {
      const renderSection = (active: boolean) => (
        <MemoryAlphabetLocaleProvider language="en">
          <AlphabetSection
            kind="number"
            title="Numbers 0–9"
            pegs={NUMBER_PEGS}
            allPegs={NUMBER_PEGS}
            choices={{}}
            chooseLabel="Choose a picture"
            chosenLabel="pictures chosen"
            pickerOpen={false}
            selectedId="n0"
            onSelect={vi.fn()}
            layout={layout}
            active={active}
          />
        </MemoryAlphabetLocaleProvider>
      );
      const { rerender } = render(renderSection(true));
      const section = screen.getByRole('region', { name: 'Numbers 0–9' });
      expect(section.querySelector('.peg-plate')).toBeTruthy();
      rerender(renderSection(false));
      expect(section.querySelector('.peg-plate')).toBeNull();
      expect(within(section).getAllByRole('button', { name: /^\d:/ })).toHaveLength(10);
      rerender(renderSection(true));
      expect(section.querySelector('.peg-plate')).toBeTruthy();
    },
  );

  it('keeps every symbol as a card and opens only the front plate', () => {
    const { onSelect } = renderDeck();
    const section = screen.getByRole('region', { name: 'Numbers 0–9' });
    expect(within(section).getAllByRole('button', { name: /^\d:/ })).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: '3: Choose a picture' }));
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '3: Choose a picture' }));
    expect(onSelect).toHaveBeenCalledWith('n3', expect.any(Boolean));
  });

  it('walks the deck with the next control', () => {
    renderDeck();
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);
  });

  it('opens the front card after a tap that never became a swipe', () => {
    const { onSelect } = renderDeck();
    const card = screen.getByRole('button', { name: '0: Choose a picture' });
    fireEvent.pointerDown(card, { button: 0, clientX: 200, clientY: 80 });
    fireEvent.pointerMove(card, { clientX: 204, clientY: 81 });
    fireEvent.pointerUp(card, { button: 0, clientX: 205, clientY: 82 });
    expect(onSelect).toHaveBeenCalledWith('n0', expect.any(Boolean));
  });

  it('opens the front card after a captured drag that springs back', () => {
    const { onSelect } = renderDeck();
    const card = screen.getByRole('button', { name: '0: Choose a picture' });
    fireEvent.pointerDown(card, { button: 0, clientX: 280, clientY: 80 });
    fireEvent.pointerMove(card, { clientX: 262, clientY: 84 });
    fireEvent.pointerUp(card, { button: 0, clientX: 261, clientY: 86 });
    expect(onSelect).toHaveBeenCalledWith('n0', expect.any(Boolean));
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);
  });

  it('still opens the front card from the keyboard after a captured drag', () => {
    const { onSelect } = renderDeck();
    const card = screen.getByRole('button', { name: '0: Choose a picture' });
    fireEvent.pointerDown(card, { button: 0, clientX: 280, clientY: 80 });
    fireEvent.pointerMove(card, { clientX: 262, clientY: 84 });
    fireEvent.pointerUp(card, { button: 0, clientX: 261, clientY: 86 });
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent.click(card, { detail: 0 });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('advances when the front plate is dragged past the commit point', () => {
    const { onSelect } = renderDeck();
    const card = screen.getByRole('button', { name: '0: Choose a picture' });
    fireEvent.pointerDown(card, { button: 0, clientX: 320, clientY: 80 });
    fireEvent.pointerMove(card, { clientX: 230, clientY: 84 });
    fireEvent.pointerUp(card, { button: 0, clientX: 220, clientY: 86 });
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('navigates the deck with Arrow keys, Home, and End in English', () => {
    renderDeck();
    const deck = screen.getByTestId('mas-deck-number');
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowRight' });
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowDown' });
    expect(document.getElementById('alphabet-card-n2')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowLeft' });
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowUp' });
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'End' });
    expect(document.getElementById('alphabet-card-n9')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'Home' });
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);
  });

  it('advances downward in Arabic while respecting horizontal RTL direction', () => {
    render(
      <MemoryAlphabetLocaleProvider language="ar">
        <AlphabetSection
          kind="number"
          title="الأرقام"
          pegs={NUMBER_PEGS}
          allPegs={NUMBER_PEGS}
          choices={{}}
          chooseLabel="اختر صورة"
          chosenLabel="صور مختارة"
          pickerOpen={false}
          selectedId="n0"
          onSelect={vi.fn()}
          layout="stack"
        />
      </MemoryAlphabetLocaleProvider>,
    );
    const deck = screen.getByTestId('mas-deck-number');
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);

    // In RTL, ArrowLeft advances horizontally and ArrowRight retreats
    fireEvent.keyDown(deck, { key: 'ArrowLeft' });
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowRight' });
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);

    // Downward arrow always advances regardless of RTL text direction
    fireEvent.keyDown(deck, { key: 'ArrowDown' });
    expect(document.getElementById('alphabet-card-n1')?.hasAttribute('data-front')).toBe(true);

    // Upward arrow always retreats regardless of RTL text direction
    fireEvent.keyDown(deck, { key: 'ArrowUp' });
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);
  });

  it('handles a one-item deck gracefully with disabled navigation controls', () => {
    const single = [NUMBER_PEGS[0]!];
    render(
      <MemoryAlphabetLocaleProvider language="en">
        <AlphabetSection
          kind="number"
          title="Numbers"
          pegs={single}
          allPegs={single}
          choices={{}}
          chooseLabel="Choose a picture"
          chosenLabel="pictures chosen"
          pickerOpen={false}
          selectedId="n0"
          onSelect={vi.fn()}
          layout="stack"
        />
      </MemoryAlphabetLocaleProvider>,
    );
    const deck = screen.getByTestId('mas-deck-number');
    const card = document.getElementById('alphabet-card-n0');
    expect(card?.hasAttribute('data-front')).toBe(true);

    expect(screen.getByRole('button', { name: 'Previous card' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Next card' }).hasAttribute('disabled')).toBe(true);

    // Arrow keys on a single-item deck clamp and do not crash
    fireEvent.keyDown(deck, { key: 'ArrowDown' });
    expect(card?.hasAttribute('data-front')).toBe(true);

    fireEvent.keyDown(deck, { key: 'ArrowUp' });
    expect(card?.hasAttribute('data-front')).toBe(true);
  });
});
