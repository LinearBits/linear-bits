/** @vitest-environment happy-dom */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryAlphabetLocaleProvider } from './memoryAlphabetLocale';
import { AlphabetSection } from './AlphabetSection';
import { NUMBER_PEGS } from './pegs';
import { DECK_WINDOW, deckCardPose } from './usePegCardDeck';

const CARD_STACK_CSS = readFileSync(resolve(__dirname, './memory-alphabet-card-stack.css'), 'utf8');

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

  it('reserves definite non-percentage deck height and fan clearance across viewports', () => {
    // Regression: putting `100%` inside `--mas-deck-size` -> `--mas-deck-art`
    // caused `height` / `min-height` on auto-height `.mas-deck__stage` and
    // `.mas-deck__board` to resolve to `auto` (0px), letting absolute cards
    // pile onto the Letters deck, "A head start", and backup controls.
    expect(CARD_STACK_CSS).toMatch(/\.mas-deck \{[^}]*container-type:\s*inline-size;/);
    expect(CARD_STACK_CSS).toMatch(/\.mas-deck \{[^}]*overflow-x:\s*clip;/);
    expect(CARD_STACK_CSS).toMatch(
      /--mas-deck-available:\s*max\(0px,\s*calc\(100cqi - var\(--mas-deck-gutter\) \* 2\)\);/,
    );
    const deckSizeDecl = CARD_STACK_CSS.match(/--mas-deck-size:[^;]+;/)?.[0] ?? '';
    expect(deckSizeDecl).toContain('var(--mas-deck-available)');
    expect(deckSizeDecl).not.toContain('%');

    const deckArtDecl = CARD_STACK_CSS.match(/--mas-deck-art:[^;]+;/)?.[0] ?? '';
    expect(deckArtDecl).toBe('--mas-deck-art: calc(var(--mas-deck-size) * 24 / 43);');
    const fanClearanceDecl = CARD_STACK_CSS.match(/--mas-deck-fan-clearance:[^;]+;/)?.[0] ?? '';
    expect(fanClearanceDecl).toBe(
      '--mas-deck-fan-clearance: calc(1.5rem + var(--mas-deck-size) * 0.16);',
    );
    expect(CARD_STACK_CSS).toMatch(
      /\.mas-deck__stage \{[^}]*height:\s*calc\(var\(--mas-deck-art\) \+ 4\.4rem\);/,
    );
    expect(CARD_STACK_CSS).toMatch(
      /\.mas-deck__board \{[^}]*min-height:\s*calc\(var\(--mas-deck-art\) \+ 5\.15rem \+ var\(--mas-deck-fan-clearance\)\);/,
    );
    expect(CARD_STACK_CSS).toMatch(
      /\.mas-deck__board \{[^}]*padding:\s*0\.75rem var\(--mas-deck-gutter\) var\(--mas-deck-fan-clearance\);/,
    );
    expect(CARD_STACK_CSS).toMatch(
      /@container \(width <= 640px\) \{[\s\S]*--mas-deck-gutter:\s*2\.8rem;/,
    );

    // Verify reserved board height clears both the front card and the farthest
    // fanned back card (including poseY + rotation + scale + ::before overhang)
    // across mobile, 795x486 Safari, and desktop widths and all slider sizes.
    const rem = 16;
    for (const containerWidth of [320, 346, 480, 620, 727, 1200]) {
      for (const artSize of [64, 112, 136, 168]) {
        const gutter = containerWidth <= 640 ? 2.8 * rem : 4.4 * rem;
        const available = Math.max(0, containerWidth - gutter * 2);
        const deckSize = Math.min(available, Math.min(540, Math.max(240, artSize * 3.8)));
        const deckArt = (deckSize * 24) / 43;
        const topPad = 0.75 * rem;
        const bottomPad = 1.5 * rem + deckSize * 0.16;
        const stageHeight = deckArt + 4.4 * rem;
        const reservedBoardHeight = topPad + stageHeight + bottomPad;

        // Front card border-box height (top pad 0.55rem + 43:24 art + ~3.5rem footer).
        const cardHeight = 0.55 * rem + ((deckSize - 1.1 * rem) * 24) / 43 + 3.5 * rem;
        const backPose = deckCardPose(DECK_WINDOW, 1, 0);
        const originY = cardHeight * 0.78;
        const rad = (Math.abs(backPose['--deck-rot']) * Math.PI) / 180;
        const scale = backPose['--deck-scale'];
        const rotatedDrop =
          (cardHeight - originY) * scale * Math.cos(rad) + (deckSize / 2) * scale * Math.sin(rad);
        const perspectiveFactor = 1800 / (1800 - backPose['--deck-z']);
        const stageMid = stageHeight / 2;
        const maxBackBottom =
          topPad +
          stageMid +
          (originY + rotatedDrop + backPose['--deck-y'] - stageMid) * perspectiveFactor +
          8;

        expect(reservedBoardHeight).toBeGreaterThan(topPad + cardHeight);
        expect(reservedBoardHeight).toBeGreaterThan(maxBackBottom);
      }
    }
  });
});
