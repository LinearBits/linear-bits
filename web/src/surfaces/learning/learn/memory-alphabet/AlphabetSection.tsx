import { memo, useEffect, useMemo, type KeyboardEvent } from 'react';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import type { MemoryAlphabetChoices } from '@/store/user-prefs/memoryAlphabetPrefs';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import { PegPlate } from './PegPlate';
import { countChosen, pegOption, type Peg } from './pegs';
import { matchingPegOptions, type ConnectionFilter } from './memoryAlphabetTools';
import {
  DECK_WINDOW,
  clampDeckIndex,
  deckCardPose,
  deckOffset,
  usePegCardDeck,
} from './usePegCardDeck';
import './memory-alphabet-card-stack.css';

export type AlphabetLayout = 'grid' | 'stack';

function previewOption(
  peg: Peg,
  choices: MemoryAlphabetChoices,
  previewChoices: MemoryAlphabetChoices | undefined,
  query: string,
  connection: ConnectionFilter,
) {
  const option = pegOption(peg, choices[peg.id]);
  const suggested = pegOption(peg, previewChoices?.[peg.id]);
  const filtered = matchingPegOptions(peg, undefined, query, connection)[0];
  return (
    option ??
    (query.trim() || connection !== 'all' ? filtered : suggested) ??
    filtered ??
    peg.options[0]!
  );
}

// Memoized: the picture-size slider and the other tabs re-render the studio
// without changing anything this grid draws.
export const AlphabetSection = memo(function AlphabetSection({
  kind,
  title,
  pegs,
  allPegs,
  choices,
  previewChoices,
  chooseLabel,
  chosenLabel,
  pickerOpen,
  selectedId,
  onSelect,
  action,
  query = '',
  connection = 'all',
  hideNames = false,
  active = true,
  layout = 'grid',
  density = 'atlas',
}: {
  kind: 'number' | 'letter';
  title: string;
  pegs: readonly Peg[];
  allPegs: readonly Peg[];
  choices: MemoryAlphabetChoices;
  previewChoices?: MemoryAlphabetChoices;
  chooseLabel: string;
  chosenLabel: string;
  pickerOpen: boolean;
  selectedId: string;
  onSelect: (id: string, keyboard: boolean) => void;
  action?: { label: string; onClick: () => void };
  query?: string;
  connection?: ConnectionFilter;
  hideNames?: boolean;
  active?: boolean;
  layout?: AlphabetLayout;
  density?: 'atlas' | 'chart';
}) {
  const locale = useMemoryAlphabetLocale();
  const tools = ALPHABET_TOOLS_TEXT[locale.language];
  const direction = locale.direction === 'rtl' ? -1 : 1;
  const total = countChosen(allPegs, choices);
  const selectedInSection = pegs.findIndex((peg) => peg.id === selectedId);
  const deck = usePegCardDeck(pegs.length, selectedInSection >= 0 ? selectedInSection : 0);
  const { setIndex } = deck;

  // Outside the drag path: a deck drag re-renders every card per frame.
  const previews = useMemo(
    () => pegs.map((peg) => previewOption(peg, choices, previewChoices, query, connection)),
    [pegs, choices, previewChoices, query, connection],
  );

  useEffect(() => {
    if (pickerOpen && selectedInSection >= 0) setIndex(selectedInSection);
  }, [pickerOpen, selectedInSection, setIndex]);

  useEffect(() => {
    if (layout !== 'stack') return;
    const dot = document.querySelector<HTMLElement>(
      `[data-testid="mas-deck-${kind}"] .mas-deck__dot[data-on]`,
    );
    const rail = dot?.parentElement;
    if (!dot || !rail) return;
    const dotRect = dot.getBoundingClientRect();
    const railRect = rail.getBoundingClientRect();
    rail.scrollBy?.({
      left: dotRect.left - railRect.left - (railRect.width - dotRect.width) / 2,
      behavior: readReducedMotion() ? 'auto' : 'smooth',
    });
  }, [deck.index, kind, layout]);

  if (!pegs.length) return null;

  const focusFront = (index: number) => {
    const peg = pegs[index];
    if (peg) queueMicrotask(() => document.getElementById(`alphabet-card-${peg.id}`)?.focus());
  };

  const onDeckKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next = deck.index;
    if (event.key === 'ArrowRight') next = deck.index + direction;
    else if (event.key === 'ArrowLeft') next = deck.index - direction;
    else if (event.key === 'ArrowDown') next = deck.index + 1;
    else if (event.key === 'ArrowUp') next = deck.index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = pegs.length - 1;
    else return;
    event.preventDefault();
    next = clampDeckIndex(next, pegs.length);
    deck.setIndex(next);
    focusFront(next);
  };

  return (
    <section className="mas-symbol-section" data-kind={kind} aria-labelledby={`mas-${kind}-title`}>
      <header className="mas-symbol-heading">
        <h2 id={`mas-${kind}-title`}>{title}</h2>
        <span
          className="mas-section-count"
          aria-label={`${title}: ${total} / ${allPegs.length} ${chosenLabel}`}
        >
          <strong>{total}</strong> / {allPegs.length}
        </span>
        {action ? (
          <button tabIndex={0} className="mas-text-button" onClick={action.onClick}>
            {action.label}
          </button>
        ) : null}
      </header>
      {layout === 'stack' ? (
        <div
          className="mas-deck"
          data-testid={`mas-deck-${kind}`}
          data-hide-names={hideNames ? '' : undefined}
          data-dragging={deck.drag.active ? '' : undefined}
          dir={locale.direction}
          onPointerDown={deck.onPointerDown}
          onPointerMove={deck.onPointerMove}
          onPointerUp={(event) => deck.onPointerUp(event, direction)}
          onPointerCancel={(event) => deck.onPointerCancel(event, direction)}
          onWheel={(event) => deck.onWheel(event, direction)}
          onKeyDown={onDeckKeyDown}
        >
          <p className="sr-only" aria-live="polite">
            {tools.cardOf(deck.index + 1, pegs.length)}
          </p>
          <div className="mas-deck__board">
            <button
              tabIndex={0}
              type="button"
              className="mas-deck__nav mas-deck__nav--prev"
              disabled={deck.index <= 0}
              aria-label={tools.previousCard}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => {
                deck.move(-1);
                focusFront(deck.index - 1);
              }}
            >
              <ChevronLeftIcon aria-hidden />
            </button>
            <div className="mas-deck__stage">
              {pegs.map((peg, index) => {
                const option = pegOption(peg, choices[peg.id]);
                const preview = previews[index]!;
                const offset = deckOffset(index, deck.index, pegs.length);
                const front = offset === 0;
                const painted = Math.abs(offset) <= DECK_WINDOW;
                return (
                  <button
                    key={peg.id}
                    id={`alphabet-card-${peg.id}`}
                    className="mas-card"
                    style={deckCardPose(offset, direction, front || painted ? deck.drag.x : 0)}
                    data-chosen={option ? '' : undefined}
                    data-front={front ? '' : undefined}
                    data-near={painted ? '' : undefined}
                    tabIndex={front ? 0 : -1}
                    aria-haspopup="dialog"
                    aria-expanded={pickerOpen && selectedId === peg.id}
                    aria-label={`${peg.symbol}: ${option?.name ?? chooseLabel}`}
                    onClick={(event) => {
                      // Only a pointer's trailing click is swallowed; under capture it
                      // can land on the deck instead, and must not eat the next Enter.
                      if (event.detail !== 0 && deck.takeClick()) return;
                      if (!front) {
                        deck.setIndex(index);
                        return;
                      }
                      onSelect(peg.id, event.detail === 0);
                    }}
                  >
                    <span className="mas-card-art" data-empty={!option ? '' : undefined}>
                      {active && painted ? <PegPlate option={preview} /> : null}
                      <span className="mas-card-symbol">{peg.symbol}</span>
                      {option ? <CheckIcon className="mas-card-mark" aria-hidden /> : null}
                    </span>
                    <span className="mas-card-foot">
                      <span className="mas-card-name" dir="auto">
                        {preview.name}
                      </span>
                      {front ? (
                        <span className="mas-card-count">
                          {deck.index + 1}/{pegs.length}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              tabIndex={0}
              type="button"
              className="mas-deck__nav mas-deck__nav--next"
              disabled={deck.index >= pegs.length - 1}
              aria-label={tools.nextCard}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => {
                deck.move(1);
                focusFront(deck.index + 1);
              }}
            >
              <ChevronRightIcon aria-hidden />
            </button>
          </div>
          <div className="mas-deck__rail">
            {pegs.map((peg, index) => (
              <button
                key={peg.id}
                type="button"
                className="mas-deck__dot"
                tabIndex={-1}
                data-on={index === deck.index ? '' : undefined}
                data-chosen={choices[peg.id] ? '' : undefined}
                aria-label={tools.showCard(peg.symbol)}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => deck.setIndex(index)}
              >
                {peg.symbol}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div
          className="mas-grid"
          aria-label={title}
          data-density={density}
          data-hide-names={hideNames ? '' : undefined}
        >
          {pegs.map((peg, index) => {
            const option = pegOption(peg, choices[peg.id]);
            const preview = previews[index]!;
            return (
              <button
                tabIndex={0}
                key={peg.id}
                id={`alphabet-card-${peg.id}`}
                className="mas-card"
                data-chosen={option ? '' : undefined}
                aria-haspopup="dialog"
                aria-expanded={pickerOpen && selectedId === peg.id}
                aria-label={`${peg.symbol}: ${option?.name ?? chooseLabel}`}
                onClick={(event) => onSelect(peg.id, event.detail === 0)}
              >
                <span className="mas-card-art" data-empty={!option ? '' : undefined}>
                  {active ? <PegPlate option={preview} size="sm" /> : null}
                  <span className="mas-card-symbol">{peg.symbol}</span>
                  {option ? <CheckIcon className="mas-card-mark" aria-hidden /> : null}
                </span>
                <span className="mas-card-name" dir="auto" title={preview.name}>
                  {preview.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
});
