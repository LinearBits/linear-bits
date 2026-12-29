import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  ShuffleIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { MemoryAlphabetHook } from '@/store/user-prefs/memoryAlphabetPrefs';
import { useMemoryAlphabetLocale } from './memoryAlphabetLocale';
import { PegPlate, PegPlateEmpty } from './PegPlate';
import {
  isMemoryAlphabetClassicScene,
  memoryAlphabetSceneAsset,
} from './memoryAlphabetSceneAssets.generated';
import { pegOption, type Peg } from './pegs';
import { PersonalPegEditor } from './PersonalPegEditor';
import { PegObjectStudio } from './PegObjectStudio';
import { ALPHABET_TOOLS_TEXT } from './alphabetToolsText';
import type { ConnectionFilter } from './memoryAlphabetTools';
import { STORY_WORLDS } from './storyWorlds';
import './memory-alphabet-editor.css';

export interface PegInspectorProps {
  peg: Peg;
  /** Option id the learner settled on, or undefined while the peg is open. */
  chosenId: string | undefined;
  onChoose: (pegId: string, optionId: string) => void;
  onClear: (pegId: string) => void;
  /** Walk to the peg before/after this one; null at either end of the board. */
  onStep: (delta: -1 | 1) => void;
  position: { index: number; total: number };
  /** Injected in tests; the app uses `Math.random`. */
  random?: () => number;
  /**
   * Bumped by the page whenever a pick swapped this panel for another peg.
   * Focus has to follow, or a keyboard user is left on a radio that now belongs
   * to a different peg's picker.
   */
  focusPickerToken?: number;
  compact?: {
    searchLabel: string;
    emptyLabel: string;
    detailsLabel: string;
    collectionLabel?: string;
    allPicturesLabel?: string;
    everydayLabel?: string;
  };
  hook?: MemoryAlphabetHook | undefined;
  onSaveHook?: ((pegId: string, hook: MemoryAlphabetHook) => void) | undefined;
  onClearHook?: ((pegId: string) => void) | undefined;
}

export function PegInspector({
  peg,
  chosenId,
  onChoose,
  onClear,
  onStep,
  position,
  random = Math.random,
  focusPickerToken = 0,
  compact,
  hook,
  onSaveHook,
  onClearHook,
}: PegInspectorProps) {
  const locale = useMemoryAlphabetLocale();
  const chosen = pegOption(peg, chosenId);
  const [query, setQuery] = useState('');
  const [connection, setConnection] = useState<ConnectionFilter>('all');
  const [collection, setCollection] = useState('all');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [seenPeg, setSeenPeg] = useState(peg.id);
  if (seenPeg !== peg.id) {
    setSeenPeg(peg.id);
    setQuery('');
    setConnection('all');
    setDetailsOpen(false);
    setHoverId(null);
    if (peg.kind !== 'number') setCollection('all');
  }
  const search = query.trim().toLocaleLowerCase(locale.language);
  const options = peg.options.filter((option) => {
    if (!compact) return true;
    if (connection !== 'all' && option.system !== connection) return false;
    const world = STORY_WORLDS.find((item) => item.choices[peg.id] === option.id);
    if (collection === 'everyday' && world) return false;
    if (collection !== 'all' && collection !== 'everyday' && world?.id !== collection) return false;
    return (
      !search ||
      `${option.name} ${option.why} ${locale.system[option.system]} ${world?.name ?? ''}`
        .toLocaleLowerCase(locale.language)
        .includes(search)
    );
  });
  const chosenIndex = chosen ? options.findIndex((option) => option.id === chosen.id) : -1;
  // Roving tabindex: the picker is one stop in the page's tab order and the
  // arrow keys move inside it, which is what `role="radiogroup"` promises.
  const [focusIndex, setFocusIndex] = useState(() => Math.max(0, chosenIndex));
  const gridRef = useRef<HTMLDivElement>(null);
  const movedByKey = useRef(false);

  // A different peg in the inspector, or a new pick on this one, restarts the
  // stop on the chosen picture — settled during render, so the picker never
  // commits a frame with the stop on another peg's option.
  const pickerKey = `${peg.id}:${chosenIndex}:${search}:${collection}:${connection}`;
  const [seenPickerKey, setSeenPickerKey] = useState(pickerKey);
  if (seenPickerKey !== pickerKey) {
    setSeenPickerKey(pickerKey);
    setFocusIndex(chosenIndex >= 0 ? chosenIndex : 0);
  }

  useEffect(() => {
    if (!movedByKey.current) return;
    movedByKey.current = false;
    const buttons = gridRef.current?.querySelectorAll<HTMLButtonElement>('[data-peg-option]');
    buttons?.[focusIndex]?.focus();
  }, [focusIndex]);

  // Skip the first run: mounting the page must not steal focus into the rail.
  const seenToken = useRef(focusPickerToken);
  useEffect(() => {
    if (seenToken.current === focusPickerToken) return;
    seenToken.current = focusPickerToken;
    // The roving stop — the chosen picture when there is one — like the popover's
    // own first focus, so the arrows move from the picture that is checked.
    const stop =
      gridRef.current?.querySelector<HTMLButtonElement>('[data-peg-option][tabindex="0"]') ??
      gridRef.current?.querySelector<HTMLButtonElement>('[data-peg-option]');
    // Mouse users see nothing (`:focus-visible`); keyboard users land in the
    // picker for the peg the page just handed them.
    stop?.focus();
  }, [focusPickerToken]);

  const moveFocus = useCallback(
    (next: number) => {
      const count = options.length;
      if (!count) return;
      const index = ((next % count) + count) % count;
      // A key that lands where focus already is (Home on the first picture)
      // renders nothing, so the flag would outlive it and pull focus into the
      // grid on the next unrelated stop change — a new peg, a search keystroke.
      if (index === focusIndex) return;
      movedByKey.current = true;
      setFocusIndex(index);
    },
    [focusIndex, options.length],
  );

  const onGridKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const { key } = event;
      const columns = compact ? 4 : 3;
      if (key === 'ArrowRight') moveFocus(focusIndex + (locale.direction === 'rtl' ? -1 : 1));
      else if (key === 'ArrowLeft') moveFocus(focusIndex + (locale.direction === 'rtl' ? 1 : -1));
      else if (key === 'ArrowDown') moveFocus(focusIndex + columns);
      else if (key === 'ArrowUp') moveFocus(focusIndex - columns);
      else if (key === 'Home') moveFocus(0);
      else if (key === 'End') moveFocus(options.length - 1);
      else return;
      event.preventDefault();
    },
    [focusIndex, moveFocus, options.length, locale.direction, compact],
  );

  const kind = locale.kind[peg.kind];
  const clearLabel = locale.inspector.clear(peg.symbol);
  const preview =
    options.find((option) => option.id === hoverId) ??
    options[focusIndex] ??
    chosen ??
    peg.options[0];

  /**
   * A picture at random, for a peg where nothing jumps out.
   *
   * Never the one already showing: a shuffle that can land on where you already
   * were reads as broken, and the reason to press it is that the current answer
   * is not working for you.
   */
  const shuffleOption = useCallback(() => {
    const pool = options.filter((option) => option.id !== chosen?.id);
    const pick = pool[Math.floor(random() * pool.length)];
    if (pick) onChoose(peg.id, pick.id);
  }, [chosen?.id, onChoose, peg.id, options, random]);

  const Container = compact ? 'div' : 'aside';
  const optionsGrid = (
    <div
      ref={gridRef}
      className="peg-inspector__options"
      role="radiogroup"
      // Spoken, not printed: "Pictures for letter Zed" beats a screen reader
      // guessing at a bare "Z".
      aria-label={locale.inspector.picturesFor(kind, peg.symbol)}
      onKeyDown={onGridKeyDown}
      onPointerLeave={() => setHoverId(null)}
    >
      {options.map((option, index) => {
        const selected = option.id === chosen?.id;
        return (
          <button
            key={option.id}
            type="button"
            data-peg-option
            data-cinematic={!option.emoji && memoryAlphabetSceneAsset(option.id) ? '' : undefined}
            data-featured-scene={isMemoryAlphabetClassicScene(option.id) ? '' : undefined}
            role="radio"
            aria-checked={selected}
            tabIndex={index === focusIndex ? 0 : -1}
            className={cn('peg-option', selected && 'peg-option--on')}
            onPointerEnter={() => setHoverId(option.id)}
            onFocus={() => setFocusIndex(index)}
            onClick={() => {
              setFocusIndex(index);
              // Clicking the picture already standing for this peg takes it
              // back off, so a mis-pick is one click to undo.
              if (selected) onClear(peg.id);
              else onChoose(peg.id, option.id);
            }}
            title={locale.inspector.optionLabel(option.name, locale.system[option.system])}
          >
            <PegPlate option={option} size="sm" />
            <span className="peg-option__name" lang={locale.properNameLanguage}>
              {option.name}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <Container
      className={cn('peg-inspector', compact && 'peg-inspector--compact')}
      aria-label={locale.inspector.label}
      data-testid="peg-inspector"
      lang={locale.language}
      dir={locale.direction}
    >
      {!compact && (
        <header className="peg-inspector__head">
          <span className="peg-inspector__symbol" aria-hidden>
            {peg.symbol}
          </span>
          <span className="peg-inspector__title">
            <span className="peg-inspector__kind">{kind}</span>
            <strong className="peg-inspector__name" lang={locale.properNameLanguage}>
              {peg.label}
            </strong>
          </span>
          <span className="peg-inspector__step">
            <button
              tabIndex={0}
              type="button"
              className="peg-inspector__step-btn"
              onClick={() => onStep(-1)}
              disabled={position.index <= 0}
              aria-label={locale.inspector.previous}
            >
              <ChevronLeftIcon className="peg-inspector__step-icon" aria-hidden />
            </button>
            <span className="peg-inspector__step-count">
              <span className="sr-only">
                {locale.inspector.position(position.index + 1, position.total)}
              </span>
              <span aria-hidden>
                {position.index + 1}/{position.total}
              </span>
            </span>
            <button
              tabIndex={0}
              type="button"
              className="peg-inspector__step-btn"
              onClick={() => onStep(1)}
              disabled={position.index >= position.total - 1}
              aria-label={locale.inspector.next}
            >
              <ChevronRightIcon className="peg-inspector__step-icon" aria-hidden />
            </button>
          </span>
        </header>
      )}

      {!compact && (
        <button
          tabIndex={0}
          type="button"
          className="peg-inspector__shuffle"
          onClick={shuffleOption}
          disabled={!options.some((option) => option.id !== chosen?.id)}
          aria-label={locale.inspector.surpriseLabel(kind, peg.symbol)}
        >
          <ShuffleIcon className="peg-inspector__shuffle-icon" aria-hidden />
          {locale.inspector.surprise}
        </button>
      )}

      {!compact && (
        <div className="peg-inspector__stage">
          {chosen ? (
            <PegPlate option={chosen} watermark={peg.symbol} eager />
          ) : (
            <PegPlateEmpty watermark={peg.symbol} />
          )}
        </div>
      )}

      {!compact && (
        <div className="peg-inspector__detail">
          {chosen ? (
            <>
              <div className="peg-inspector__detail-head">
                <div className="peg-inspector__chosen-copy">
                  <h3
                    className="peg-inspector__chosen"
                    lang={chosen.system === 'personal' ? undefined : locale.properNameLanguage}
                    dir="auto"
                  >
                    {chosen.name}
                  </h3>
                </div>
                <button
                  tabIndex={0}
                  type="button"
                  className="peg-inspector__clear"
                  onClick={() => onClear(peg.id)}
                  title={clearLabel}
                >
                  <XIcon className="peg-inspector__clear-icon" aria-hidden />
                  <span className="sr-only">{clearLabel}</span>
                </button>
              </div>
              <p className="peg-inspector__why">
                <span className="peg-inspector__system" title={chosen.why}>
                  {locale.system[chosen.system]}
                </span>
              </p>
              <p
                className="peg-inspector__reason"
                dir="auto"
                lang={chosen.system === 'personal' ? undefined : 'en'}
              >
                {chosen.why}
              </p>
            </>
          ) : (
            <>
              <h3 className="peg-inspector__chosen peg-inspector__chosen--empty">
                {locale.inspector.emptyTitle}
              </h3>
              <p className="peg-inspector__why peg-inspector__why--empty">
                {locale.inspector.emptyHint(peg.symbol)}
              </p>
            </>
          )}
        </div>
      )}

      {compact ? (
        <div className="peg-picker-layout">
          <div className="peg-picker-preview" data-testid="peg-picker-preview">
            <div className="peg-picker-preview__card">
              <div className="peg-inspector__stage" aria-hidden>
                {preview ? (
                  <PegPlate option={preview} watermark={peg.symbol} fit="cover" eager />
                ) : (
                  <PegPlateEmpty watermark={peg.symbol} />
                )}
              </div>
            </div>
          </div>
          <div className="peg-picker-side">
            <div className="peg-picker-toolbar">
              <label className="peg-picker-search">
                <SearchIcon size={14} aria-hidden />
                <input
                  type="search"
                  value={query}
                  placeholder={compact.searchLabel}
                  aria-label={compact.searchLabel}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    setFocusIndex(0);
                    gridRef.current?.querySelector<HTMLButtonElement>('[data-peg-option]')?.focus();
                  }}
                />
              </label>
              <select
                className="peg-picker-system"
                aria-label={ALPHABET_TOOLS_TEXT[locale.language].association}
                value={connection}
                onChange={(event) => setConnection(event.target.value as ConnectionFilter)}
              >
                <option value="all">{ALPHABET_TOOLS_TEXT[locale.language].allTypes}</option>
                {[...new Set(peg.options.map((option) => option.system))].map((system) => (
                  <option value={system} key={system}>
                    {locale.system[system]}
                  </option>
                ))}
              </select>
              <button
                tabIndex={0}
                type="button"
                className="peg-inspector__shuffle"
                onClick={shuffleOption}
                disabled={!options.some((option) => option.id !== chosen?.id)}
                aria-label={locale.inspector.surpriseLabel(kind, peg.symbol)}
              >
                <ShuffleIcon className="peg-inspector__shuffle-icon" aria-hidden />
                {locale.inspector.surprise}
              </button>
              {peg.kind === 'number' ? (
                <label className="peg-picker-collection">
                  <span className="sr-only">{compact.collectionLabel ?? 'Picture collection'}</span>
                  <select
                    aria-label={compact.collectionLabel ?? 'Picture collection'}
                    value={collection}
                    onChange={(event) => setCollection(event.target.value)}
                  >
                    <option value="all">{compact.allPicturesLabel ?? 'All pictures'}</option>
                    <option value="everyday">{compact.everydayLabel ?? 'Everyday objects'}</option>
                    {STORY_WORLDS.map((world) => (
                      <option key={world.id} value={world.id}>
                        {world.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {preview ? (
              <div className="peg-inspector__detail">
                <div className="peg-inspector__detail-head">
                  <div className="peg-inspector__chosen-copy">
                    <h3
                      className="peg-inspector__chosen"
                      lang={preview.system === 'personal' ? undefined : locale.properNameLanguage}
                      dir="auto"
                    >
                      {preview.name}
                    </h3>
                    <p className="peg-inspector__meaning" title={preview.why} dir="auto">
                      <span className="peg-picker-kicker">{locale.system[preview.system]}</span>
                      <span
                        className="peg-picker-why"
                        lang={preview.system === 'personal' ? undefined : 'en'}
                      >
                        {preview.why}
                      </span>
                    </p>
                  </div>
                  {chosen?.id === preview.id ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="peg-inspector__clear"
                      onClick={() => onClear(peg.id)}
                      title={clearLabel}
                    >
                      <XIcon className="peg-inspector__clear-icon" aria-hidden />
                      <span className="sr-only">{clearLabel}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
            {options.length > 0 ? (
              optionsGrid
            ) : (
              <p role="status" className="peg-picker-empty">
                {compact.emptyLabel}
              </p>
            )}
            <button
              tabIndex={0}
              type="button"
              className="peg-picker-details-toggle"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((value) => !value)}
            >
              <span>{compact.detailsLabel}</span>
              <ChevronDownIcon
                size={14}
                aria-hidden
                className={detailsOpen ? 'peg-picker-details-toggle__open' : undefined}
              />
            </button>
            {detailsOpen ? (
              <div className="peg-picker-details">
                <PegObjectStudio
                  key={peg.id}
                  option={chosen ?? options[focusIndex] ?? peg.options[0]!}
                />
                {chosen ? (
                  <p className="peg-picker-details__reason" dir="auto">
                    {chosen.why}
                  </p>
                ) : null}
                <PersonalPegEditor
                  peg={peg}
                  chosen={chosen}
                  onChoose={onChoose}
                  hook={hook}
                  onSaveHook={onSaveHook}
                  onClearHook={onClearHook}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {optionsGrid}
          <PegObjectStudio key={peg.id} option={chosen ?? options[focusIndex] ?? peg.options[0]!} />
          <div className="peg-picker-details">
            <PersonalPegEditor
              peg={peg}
              chosen={chosen}
              onChoose={onChoose}
              hook={hook}
              onSaveHook={onSaveHook}
              onClearHook={onClearHook}
            />
          </div>
        </>
      )}
    </Container>
  );
}
