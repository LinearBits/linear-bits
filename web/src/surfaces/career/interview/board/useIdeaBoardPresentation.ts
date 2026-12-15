/**
 * Presentation mode's state for the board surface: the slides (in the
 * deck's order), the current one, smooth camera flights between them, a
 * click-to-zoom on any card, and the page-level switch that hides the app
 * chrome. In a room the show's place is published so the audience can
 * follow. Ending the show puts the camera back where it was.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';
import { PRESENT_BOARD_EVENT, type PresentationSlide } from './ideaBoardPresentation';
import { sequenceFor, startIndexFor, type Deck } from './ideaBoardDeck';
import { PRESENT_INSETS, fitRect, type Viewport } from './ideaBoardCamera';
import { clearOwnLive, observeLive, readLive, writeLive } from './ideaBoardPresentLive';
import type { BoardCamera } from './useIdeaBoardCamera';

const EMPTY_DECK: Deck = {};

export interface BoardPresentation {
  presenting: boolean;
  index: number;
  slides: readonly PresentationSlide[];
  start: (fromSlide?: string) => void;
  go: (index: number) => void;
  exit: () => void;
  /** Stop a camera glide (a hand on the wheel or a drag takes over). */
  cancelMotion: () => void;
  /** The card the presenter zoomed into, if any. */
  zoomed: string | null;
  /** Zoom into a card on the slide (null returns to the slide). */
  zoomInto: (cardId: string | null) => void;
  /** What the spotlight rings: the zoomed card, the slide, or nothing (overview, views). */
  spot: Rect | null;
  blank: boolean;
  setBlank: (blank: boolean) => void;
  /** When the show started (ms since epoch), for the presenter's timer. */
  startedAt: number;
  /** Screen px on the right that a docked presenter view covers. */
  setSafeRight: (px: number) => void;
}

/** What the camera frames for a slide (or a card zoomed into on it). */
function slideFrame(slide: PresentationSlide, zoomRect: Rect | null): Rect {
  return zoomRect ?? slide.focus ?? slide.rect;
}

function slideSpot(slide: PresentationSlide | undefined, zoomRect: Rect | null): Rect | null {
  if (!slide) return null;
  if (zoomRect) return zoomRect;
  if (slide.focus) return slide.focus;
  return slide.kind === 'overview' || slide.kind === 'view' ? null : slide.rect;
}

export function useIdeaBoardPresentation({
  notes,
  sections,
  sizeOf,
  kindLabel,
  deck = EMPTY_DECK,
  page,
  active,
  ready,
  stageRef,
  viewportRef,
  camera,
  minZoom,
  doc = null,
  live,
  onStart,
  onEnd,
  onTakenOver,
}: {
  notes: readonly IdeaNote[];
  sections: readonly IdeaSection[];
  sizeOf: (note: IdeaNote) => { width: number; height: number };
  kindLabel?: (kind: IdeaNote['kind']) => string;
  /** The board's slide deck (order, skips, renames, notes, framing). */
  deck?: Deck;
  /** The board page shown (`notes` and `sections` are its own): the show runs its slides. */
  page?: string;
  active: boolean;
  ready: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  viewportRef: React.MutableRefObject<Viewport>;
  /** The board camera: flights share its one motion (a zoom cancels a flight). */
  camera: Pick<BoardCamera, 'fly' | 'cancelFlight'>;
  minZoom: number;
  /** The board's document, where a room's live show is published. */
  doc?: Y.Doc | null;
  /**
   * Publish the show to the room as this person (only when they may write the
   * board; nothing is written while `enabled` is false), with the page it is
   * on (default: `page`) so followers turn to it.
   */
  live?: { selfId: string; name: string; enabled: boolean; page?: string };
  /** Clear selection, menus and drawers before the first slide. */
  onStart: () => void;
  /** The show ended (the board can take edits again). */
  onEnd?: () => void;
  /**
   * Someone else started a show while this one ran: theirs is the room's now
   * and this screen stops publishing (its own show keeps going here).
   */
  onTakenOver?: ((presenter: string) => void) | undefined;
}): BoardPresentation {
  const [index, setIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const [blank, setBlank] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [safeRight, setSafeRight] = useState(0);
  const safeRightRef = useRef(safeRight);
  safeRightRef.current = safeRight;
  const presenting = index !== null;
  const sizeOfRef = useRef(sizeOf);
  sizeOfRef.current = sizeOf;
  const kindLabelRef = useRef(kindLabel);
  kindLabelRef.current = kindLabel;
  const slides = useMemo(
    () =>
      presenting
        ? sequenceFor({ notes, sections }, deck, sizeOfRef.current, kindLabelRef.current, page)
            .slides
        : [],
    [presenting, notes, sections, deck, page],
  );
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const beforeRef = useRef<Viewport | null>(null);
  const { fly, cancelFlight: cancel } = camera;
  /** The stage size the current slide was framed for. */
  const framedSizeRef = useRef<{ width: number; height: number } | null>(null);

  const zoomedNote = zoomed ? notes.find((entry) => entry.id === zoomed) : undefined;
  const zoomRect = useMemo(
    () =>
      zoomedNote ? { x: zoomedNote.x, y: zoomedNote.y, ...sizeOfRef.current(zoomedNote) } : null,
    [zoomedNote],
  );
  const zoomRectRef = useRef(zoomRect);
  zoomRectRef.current = zoomRect;

  const frameSlide = useCallback(
    (slide: PresentationSlide | undefined, animate: boolean) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!slide || !rect || rect.width < 100 || rect.height < 100) return;
      framedSizeRef.current = { width: rect.width, height: rect.height };
      const zoom = zoomRectRef.current;
      const close = !!zoom || !!slide.focus || slide.kind === 'card';
      fly(
        fitRect(slideFrame(slide, zoom), rect, {
          insets: { ...PRESENT_INSETS, right: PRESENT_INSETS.right + safeRightRef.current },
          minZoom,
          maxZoom: zoom ? 2.4 : close ? 1.6 : 1.25,
          scale: zoom ? 1 : slide.scale,
        }),
        animate,
      );
    },
    [fly, stageRef, minZoom],
  );

  const deckRef = useRef(deck);
  deckRef.current = deck;
  const showIdRef = useRef('');
  /** Another presenter took the room over: this show stops publishing. */
  const yieldedRef = useRef(false);
  /** The last frame the room was shown that revealed nothing private. */
  const sharedFrameRef = useRef<Rect | null>(null);
  const start = useCallback(
    (fromSlide?: string) => {
      const next = sequenceFor(
        { notes, sections },
        deckRef.current,
        sizeOfRef.current,
        kindLabelRef.current,
        page,
      );
      if (!next.slides.length) return;
      onStart();
      beforeRef.current = beforeRef.current ?? { ...viewportRef.current };
      // Hide the page chrome now, so the first slide is framed in the final stage.
      document.documentElement.dataset.boardPresenting = '';
      setZoomed(null);
      setBlank(false);
      setStartedAt(Date.now());
      showIdRef.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      sharedFrameRef.current = null;
      // Starting a show takes the room over, whoever's show it followed.
      yieldedRef.current = false;
      setIndex(startIndexFor(next.rows, next.catalog, fromSlide));
    },
    [notes, sections, page, onStart, viewportRef],
  );

  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const liveRef = useRef(live);
  liveRef.current = live;
  const docRef = useRef(doc);
  docRef.current = doc;
  const exit = useCallback(() => {
    delete document.documentElement.dataset.boardPresenting;
    onEndRef.current?.();
    setIndex(null);
    setZoomed(null);
    setBlank(false);
    const self = liveRef.current?.enabled ? liveRef.current.selfId : '';
    if (docRef.current && self) clearOwnLive(docRef.current, self);
    const before = beforeRef.current;
    beforeRef.current = null;
    if (before) fly(before, true);
  }, [fly]);

  const go = useCallback((next: number) => {
    setZoomed(null);
    setIndex((current) =>
      current === null ? current : Math.max(0, Math.min(slidesRef.current.length - 1, next)),
    );
  }, []);

  // Edits mid-show keep the audience on the same slide: follow it to its new
  // place in the list, or stay in range when it is gone. Only a changed slide
  // list runs this — stepping through slides does not.
  const shownIdRef = useRef<string | null>(null);
  const indexRef = useRef(index);
  indexRef.current = index;
  const exitRef = useRef(exit);
  exitRef.current = exit;
  useEffect(() => {
    const at = indexRef.current;
    if (at === null) {
      shownIdRef.current = null;
      return;
    }
    if (!slides.length) {
      exitRef.current();
      return;
    }
    const shown = shownIdRef.current;
    if (shown && slides[at]?.id !== shown) {
      const moved = slides.findIndex((slide) => slide.id === shown);
      if (moved >= 0) {
        setIndex(moved);
        return;
      }
    }
    if (at > slides.length - 1) setIndex(slides.length - 1);
  }, [slides]);
  useEffect(() => {
    if (index === null) shownIdRef.current = null;
  }, [index]);

  // A new slide, a zoom, or a new framing for the slide moves the camera;
  // card edits during the show do not. When the list itself changed and the
  // shown slide only moved, the follow effect above re-points the index
  // first — no detour to whatever slid into place.
  const framedSlidesRef = useRef(slides);
  const framedKeyRef = useRef('');
  const current = index === null ? undefined : slides[index];
  const frameKey = current
    ? [
        current.id,
        zoomed ?? '',
        JSON.stringify(current.focus ?? null),
        current.scale ?? 1,
        safeRight,
      ].join('|')
    : '';
  useEffect(() => {
    const listChanged = framedSlidesRef.current !== slides;
    framedSlidesRef.current = slides;
    if (index === null) {
      framedKeyRef.current = '';
      return;
    }
    const slide = slidesRef.current[index];
    if (!slide || frameKey === framedKeyRef.current) return;
    if (
      listChanged &&
      slide.id !== shownIdRef.current &&
      slides.some((entry) => entry.id === shownIdRef.current)
    )
      return;
    shownIdRef.current = slide.id;
    framedKeyRef.current = frameKey;
    frameSlide(slide, true);
  }, [index, slides, frameKey, frameSlide]);

  // Entering full screen (or any resize) re-frames the current slide.
  useEffect(() => {
    const stage = stageRef.current;
    if (index === null || !stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const size = entry?.contentRect;
      const framed = framedSizeRef.current;
      if (!size || (framed && framed.width === size.width && framed.height === size.height)) return;
      frameSlide(slidesRef.current[index], false);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [index, frameSlide, stageRef]);

  // The page hides its chrome (header, tabs, transport) while the show runs.
  useEffect(() => {
    if (!presenting) return;
    const root = document.documentElement;
    root.dataset.boardPresenting = '';
    return () => {
      delete root.dataset.boardPresenting;
    };
  }, [presenting]);

  // Leaving the board (Tools view) ends the show.
  useEffect(() => {
    if (!active && presenting) exit();
  }, [active, presenting, exit]);

  const startRef = useRef(start);
  startRef.current = start;
  const canStart = active && ready;
  useEffect(() => {
    if (!canStart) return;
    const onPresent = (event: Event) => {
      const from = (event as CustomEvent<{ from?: string }>).detail?.from;
      startRef.current(from);
    };
    window.addEventListener(PRESENT_BOARD_EVENT, onPresent);
    return () => window.removeEventListener(PRESENT_BOARD_EVENT, onPresent);
  }, [canStart]);

  const spot = slideSpot(current, zoomRect);

  // The room follows along: publish the show's place on every step, and
  // clear it when the show ends, the tab goes, or publishing stops.
  const liveOn = !!doc && !!live?.enabled && !!live.selfId;
  const selfId = live?.selfId ?? '';
  const selfName = live?.name ?? '';
  const livePage = live?.page ?? page;
  const total = slides.length;
  // A slide of a private or host-only card or section stays off the room's
  // screens: guests get a blank slide with no title, never what it shows.
  // So does a shared slide while it zooms into, or is framed on, a private card.
  const privateSlide = !!current && isPrivateSlide(current, notes, sections);
  const focusId = current?.focus ? deck[current.id]?.focus : undefined;
  const privateFocus = !!focusId && !!notes.find((note) => note.id === focusId)?.visibility;
  const hidden = privateSlide || !!zoomedNote?.visibility || privateFocus;
  // Card counts would also count this screen's private cards: the room gets none.
  const hasLocal = notes.some((note) => note.visibility) || sections.some((s) => s.visibility);
  const eyebrow = !current || hidden ? '' : roomEyebrow(current, hasLocal);
  useEffect(() => {
    if (!liveOn || !doc || !current || yieldedRef.current) return;
    // A hidden slide frames nothing private: the shared slide itself, or
    // where the room already was (nowhere yet: followers stay put).
    const frame = !hidden
      ? slideFrame(current, zoomRect)
      : privateSlide
        ? sharedFrameRef.current
        : current.rect;
    if (!hidden) sharedFrameRef.current = frame;
    writeLive(doc, {
      by: selfId,
      name: selfName,
      show: showIdRef.current,
      slideId: privateSlide ? 'private' : current.id,
      index: index ?? 0,
      total,
      title: hidden ? 'Private slide' : current.title,
      eyebrow,
      frame,
      spot: hidden ? null : spot,
      zoomed: !hidden && !!zoomRect,
      blank: blank || hidden,
      ...(livePage ? { page: livePage } : {}),
    });
  }, [
    liveOn,
    doc,
    selfId,
    selfName,
    current,
    index,
    total,
    zoomRect,
    spot,
    blank,
    hidden,
    privateSlide,
    eyebrow,
    livePage,
  ]);
  // One show at a time in a room. A show someone else starts after this one is
  // an explicit takeover: the room follows theirs, and this screen stops writing
  // its slides over it (two presenters used to flip the audience back and forth).
  const onTakenOverRef = useRef(onTakenOver);
  onTakenOverRef.current = onTakenOver;
  useEffect(() => {
    if (!liveOn || !doc || !presenting) return;
    const check = () => {
      if (yieldedRef.current) return;
      const record = readLive(doc);
      if (!record || record.by === selfId || record.show === showIdRef.current) return;
      yieldedRef.current = true;
      onTakenOverRef.current?.(record.name);
    };
    return observeLive(doc, check);
  }, [liveOn, doc, presenting, selfId]);
  useEffect(() => {
    if (!liveOn || !doc) return;
    // Only while this person may still write the board (access can drop mid-show).
    const clear = () => {
      if (liveRef.current?.enabled) clearOwnLive(doc, selfId);
    };
    // A record left by this person's crashed tab is stale the moment they are back.
    if (indexRef.current === null) clear();
    window.addEventListener('pagehide', clear);
    return () => {
      window.removeEventListener('pagehide', clear);
      clear();
    };
  }, [liveOn, doc, selfId]);

  return {
    presenting,
    index: index ?? 0,
    slides,
    start,
    go,
    exit,
    cancelMotion: cancel,
    zoomed: zoomRect ? zoomed : null,
    zoomInto: setZoomed,
    spot,
    blank,
    setBlank,
    startedAt,
    setSafeRight,
  };
}

/** A card or section slide whose item lives in this browser's local layer. */
export function isPrivateSlide(
  slide: Pick<PresentationSlide, 'id'>,
  notes: readonly Pick<IdeaNote, 'id' | 'visibility'>[],
  sections: readonly Pick<IdeaSection, 'id' | 'visibility'>[],
): boolean {
  const split = slide.id.indexOf(':');
  const kind = slide.id.slice(0, split);
  const id = slide.id.slice(split + 1);
  if (kind === 'card') return !!notes.find((note) => note.id === id)?.visibility;
  if (kind === 'section') return !!sections.find((section) => section.id === id)?.visibility;
  return false;
}

/** The caption the room sees: counted captions are dropped while a local layer exists. */
export function roomEyebrow(
  slide: Pick<PresentationSlide, 'kind' | 'eyebrow'>,
  hasLocal: boolean,
): string {
  if (!hasLocal) return slide.eyebrow;
  if (slide.kind === 'overview' || slide.kind === 'cards') return '';
  if (slide.kind === 'section' && /^\d+ cards?$/.test(slide.eyebrow)) return '';
  return slide.eyebrow;
}
