import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { ArrowLeft, ArrowRight, Grid2X2, Images } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { parsePatternVerseHash, writePatternVerseHash } from '@/lib/navigation/patternVerseRoute';
import {
  PATTERN_VERSE_CHARACTERS,
  PATTERN_VERSE_CHARACTER_IDS,
  patternVersePortraitThumb,
  type PatternVerseCharacter,
  type PatternVerseCharacterId,
} from './patternVerseCharacters';
import { countLabel } from '@/lib/utils/plural';
import { isEditableTarget } from '@/lib/utils/keyboard';

type GalleryMode = 'gallery' | 'focus';

function isCharacterId(value: string | undefined): value is PatternVerseCharacterId {
  return (PATTERN_VERSE_CHARACTER_IDS as readonly string[]).includes(value ?? '');
}

function readFocusedCharacter(): PatternVerseCharacterId | null {
  if (typeof location === 'undefined') return null;
  const parsed = parsePatternVerseHash(location.hash, location.pathname);
  return isCharacterId(parsed?.characterId) ? parsed.characterId : null;
}

function CharacterDetails({ character }: Readonly<{ character: PatternVerseCharacter }>) {
  return (
    <details className="pattern-verse-disclosure">
      <summary>Character details</summary>
      <div>
        <p>{character.description}</p>
        <dl>
          {/* The internal slug was surfaced as "Character ID". It means nothing
              to a reader and this page is public. */}
          <div>
            <dt>Memory pattern</dt>
            <dd>{character.room.pattern}</dd>
          </div>
          {character.prerequisites && character.prerequisites.length > 0 ? (
            <div>
              <dt>Prerequisites</dt>
              <dd>{character.prerequisites.join(', ')}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </details>
  );
}

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';

function modalDialogOwnsKeys(target: EventTarget | null): boolean {
  if (target instanceof Element && target.closest(DIALOG_SELECTOR)) return true;
  return document.querySelector('[aria-modal="true"], dialog[open]') !== null;
}

export function PatternVerseCharacterGallery() {
  const focused = readFocusedCharacter();
  const [mode, setMode] = useState<GalleryMode>(focused ? 'focus' : 'gallery');
  const [activeId, setActiveId] = useState<PatternVerseCharacterId>(
    focused ?? PATTERN_VERSE_CHARACTERS[0]!.id,
  );
  const galleryRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const galleryButtonRef = useRef<HTMLButtonElement>(null);
  const openingPortrait = useRef<PatternVerseCharacterId | null>(null);
  const wasInFocus = useRef(false);
  useLayoutEffect(() => {
    const wasFocused = wasInFocus.current;
    wasInFocus.current = mode === 'focus';
    if (mode === 'focus' && !wasFocused) {
      galleryRef.current?.scrollIntoView?.({
        block: 'start',
        inline: 'nearest',
        behavior: 'instant',
      });
      if (!modalDialogOwnsKeys(document.activeElement)) {
        focusRef.current?.focus({ preventScroll: true });
      }
    } else if (mode === 'gallery' && wasFocused) {
      const portrait = openingPortrait.current;
      openingPortrait.current = null;
      const hash = location.hash;
      if (hash && hash !== '#city-cast' && !hash.startsWith('#c/')) return;
      if (modalDialogOwnsKeys(document.activeElement)) return;
      const source = portrait
        ? document
            .getElementById(`character-${portrait}`)
            ?.querySelector<HTMLButtonElement>('.pattern-verse-character__open')
        : null;
      (source ?? galleryButtonRef.current)?.focus();
    }
  }, [mode]);
  useEffect(() => {
    const sync = () => {
      const id = readFocusedCharacter();
      if (id) {
        setActiveId(id);
        setMode('focus');
        return;
      }
      setMode('gallery');
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      unsub();
    };
  }, []);
  const activeIndex = useMemo(() => {
    const index = PATTERN_VERSE_CHARACTERS.findIndex((character) => character.id === activeId);
    return index >= 0 ? index : 0;
  }, [activeId]);
  const activeCharacter = PATTERN_VERSE_CHARACTERS[activeIndex] ?? PATTERN_VERSE_CHARACTERS[0]!;

  const showCharacter = (id: PatternVerseCharacterId) => {
    setActiveId(id);
    setMode('focus');
    writePatternVerseHash(id, { replace: false });
  };

  const showGallery = useCallback(() => {
    setMode('gallery');
    writePatternVerseHash(null, { replace: false });
  }, []);

  useEffect(() => {
    if (mode !== 'focus') return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.altKey || event.ctrlKey || event.metaKey) return;
      // A dialog open above the one-by-one view owns this Escape: closing it
      // must not also drop the learner back to the gallery.
      if (
        event.defaultPrevented ||
        isEditableTarget(event.target) ||
        modalDialogOwnsKeys(event.target)
      )
        return;
      event.preventDefault();
      showGallery();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mode, showGallery]);

  const move = (direction: -1 | 1) => {
    const nextIndex =
      (activeIndex + direction + PATTERN_VERSE_CHARACTERS.length) % PATTERN_VERSE_CHARACTERS.length;
    const next = PATTERN_VERSE_CHARACTERS[nextIndex] ?? PATTERN_VERSE_CHARACTERS[0]!;
    setActiveId(next.id);
    writePatternVerseHash(next.id, { replace: true });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      mode !== 'focus' ||
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      isEditableTarget(event.target) ||
      modalDialogOwnsKeys(event.target)
    ) {
      return;
    }
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  };

  return (
    <div className="pattern-verse-gallery" onKeyDown={handleKeyDown} ref={galleryRef}>
      <div className="pattern-verse-gallery__toolbar" aria-label="Character view">
        <div className="pattern-verse-view-switch" role="group" aria-label="Choose character view">
          <button
            ref={galleryButtonRef}
            type="button"
            aria-pressed={mode === 'gallery'}
            onClick={showGallery}
          >
            <Grid2X2 aria-hidden /> Gallery
          </button>
          <button
            type="button"
            aria-pressed={mode === 'focus'}
            onClick={() => showCharacter(activeId)}
          >
            <Images aria-hidden /> One by one
          </button>
        </div>
        <p aria-live="polite" aria-atomic="true">
          {mode === 'gallery'
            ? countLabel(PATTERN_VERSE_CHARACTERS.length, 'character')
            : `${activeCharacter.name} · ${activeIndex + 1} of ${PATTERN_VERSE_CHARACTERS.length}`}
        </p>
      </div>

      {mode === 'gallery' ? (
        <div className="pattern-verse-cast__grid" data-testid="character-gallery">
          {PATTERN_VERSE_CHARACTERS.map((character, index) => (
            <article
              id={`character-${character.id}`}
              className="pattern-verse-character"
              data-character-id={character.id}
              key={character.id}
            >
              <button
                className="pattern-verse-character__open"
                type="button"
                onClick={() => {
                  openingPortrait.current = character.id;
                  showCharacter(character.id);
                }}
                aria-label={`View ${character.name} one by one`}
              >
                <img
                  src={patternVersePortraitThumb(character.id, 512)}
                  alt=""
                  width={512}
                  height={512}
                  loading={index < 4 ? 'eager' : 'lazy'}
                  decoding="async"
                />
                <ContentMark />
                <span className="pattern-verse-character__overlay">
                  <small>{character.title}</small>
                  <strong>{character.name}</strong>
                  <em>{character.district}</em>
                </span>
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div
          className="pattern-verse-focus"
          id={`character-${activeCharacter.id}`}
          data-character-id={activeCharacter.id}
          data-testid="character-focus"
          ref={focusRef}
          role="region"
          tabIndex={0}
          aria-label={`${activeCharacter.name}, ${activeIndex + 1} of ${PATTERN_VERSE_CHARACTERS.length}`}
        >
          <div className="pattern-verse-focus__stage">
            <div className="pattern-verse-focus__media" key={activeCharacter.id}>
              <figure className="pattern-verse-focus__portrait">
                <img
                  src={activeCharacter.portrait}
                  alt={`${activeCharacter.name}, ${activeCharacter.title}`}
                  decoding="async"
                />
                <ContentMark />
              </figure>
              <figure className="pattern-verse-focus__room">
                <img
                  src={activeCharacter.room.image}
                  alt={`${activeCharacter.room.title} memory room with ${activeCharacter.name}`}
                  decoding="async"
                />
                <ContentMark />
                <figcaption>
                  <span>{activeCharacter.room.pattern}</span>
                  {activeCharacter.room.title}
                </figcaption>
              </figure>
            </div>
            <button
              className="pattern-verse-focus__arrow pattern-verse-focus__arrow--previous"
              type="button"
              onClick={() => move(-1)}
              aria-keyshortcuts="ArrowLeft"
              aria-label="Previous character"
            >
              <ArrowLeft aria-hidden />
            </button>
            <button
              className="pattern-verse-focus__arrow pattern-verse-focus__arrow--next"
              type="button"
              onClick={() => move(1)}
              aria-keyshortcuts="ArrowRight"
              aria-label="Next character"
            >
              <ArrowRight aria-hidden />
            </button>
          </div>

          <div className="pattern-verse-focus__caption">
            <div>
              <p>{activeCharacter.title}</p>
              <h3>{activeCharacter.name}</h3>
              <span>{activeCharacter.district}</span>
            </div>
            <CharacterDetails character={activeCharacter} />
          </div>

          <div className="pattern-verse-filmstrip" aria-label="Choose a character">
            {PATTERN_VERSE_CHARACTERS.map((character) => (
              <button
                type="button"
                key={character.id}
                aria-label={`Show ${character.name}`}
                aria-current={character.id === activeId ? 'true' : undefined}
                onClick={() => showCharacter(character.id)}
              >
                <img
                  src={patternVersePortraitThumb(character.id)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span>{character.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
