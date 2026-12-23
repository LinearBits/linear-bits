/**
 * Image node kind. The picture lives in `note.media` (a data URL or an
 * http(s) link — never `body`, which is capped for text); per-card settings
 * live in `meta`: `fit` (contain | cover), `caption`, `alt`, and `w`/`h` (pixel
 * size, written when a file is uploaded). Upload, paste, drop or link a
 * picture; big files are downscaled in the browser before they are shared.
 */
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CaptionsIcon,
  CheckIcon,
  ClipboardListIcon,
  CropIcon,
  DownloadIcon,
  ImageOffIcon,
  ImagePlusIcon,
  ImageUpIcon,
  ImageIcon as ImageIcon,
  LinkIcon as LinkIcon,
  Link2Icon,
  Maximize2Icon,
  PenLineIcon,
  RatioIcon,
  ShrinkIcon,
  StickyNoteIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote } from './ideaBoardDocument';
import { focusCard, trapDialogTab, useIdeaNoteDraft } from './ideaCardBodyKit';
import {
  boardFileName,
  downloadBoardFile,
  fittedImageCardSize,
  mediaExtension,
  pickBoardImageFile,
  prepareBoardImage,
} from './ideaBoardImage';
import type {
  IdeaNodeAction,
  IdeaNodeBodyProps,
  IdeaNodeEnv,
  IdeaNodeKindModule,
} from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { SettingsRow, SettingsSegmented, SettingsText } from './IdeaSettingsControls';
import './idea-node-image.css';

const IMAGE_SIZE = { width: 300, height: 220 };
const HEADER_HEIGHT = 30;
const META_ROW_HEIGHT = 24;
const CAPTION_HEIGHT = 23;
const CARD_BORDER = 2;
const CAPTION_MAX = 140;
const ALT_MAX = 300;
const SKETCH_CARD_WIDTH = 720;

export type ImageFit = 'contain' | 'cover';

function imageFitOf(note: Pick<IdeaNote, 'meta'>): ImageFit {
  return note.meta.fit === 'cover' ? 'cover' : 'contain';
}

function imageCaptionOf(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.caption === 'string'
    ? note.meta.caption.slice(0, CAPTION_MAX).trim()
    : '';
}

function imageAltOf(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.alt === 'string' ? note.meta.alt.slice(0, ALT_MAX).trim() : '';
}

function isLink(media: string): boolean {
  return /^https?:\/\//.test(media);
}

/** Image links the board accepts: https only (the CSP blocks plain http images). */
const IMAGE_LINK = /^https:\/\/\S+$/;

/* ---- tiny external stores (lightbox + measured sizes), shared with actions ---- */

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const lightbox = createStore<string | null>(null);

function openImageLightbox(noteId: string): void {
  lightbox.set(noteId);
}

/** `media` is the measured string itself (shared, not copied), so any edit misses. */
interface MeasuredSize {
  media: string;
  width: number;
  height: number;
}
const measured = createStore<ReadonlyMap<string, MeasuredSize>>(new Map());

function recordSize(noteId: string, media: string, width: number, height: number): void {
  const current = measured.get().get(noteId);
  if (current && current.media === media && current.width === width && current.height === height)
    return;
  const next = new Map(measured.get());
  next.set(noteId, { media, width, height });
  measured.set(next);
}

/** The entry holds the card's whole media string: drop it with the card. */
function forgetSize(noteId: string): void {
  if (!measured.get().has(noteId)) return;
  const next = new Map(measured.get());
  next.delete(noteId);
  measured.set(next);
}

function sizeFrom(
  note: Pick<IdeaNote, 'media' | 'meta'>,
  seen: MeasuredSize | undefined,
): { width: number; height: number } | null {
  if (!note.media) return null;
  if (seen && seen.media === note.media) return { width: seen.width, height: seen.height };
  const { w, h } = note.meta;
  return typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0
    ? { width: w, height: h }
    : null;
}

/** Pixel size of the card's picture: as loaded here, else as recorded at upload. */
function imageSizeOf(
  note: Pick<IdeaNote, 'id' | 'media' | 'meta'>,
): { width: number; height: number } | null {
  return sizeFrom(note, measured.get().get(note.id));
}

/** Re-renders only when this card's own entry changes, not on every image load. */
function useImageSize(note: Pick<IdeaNote, 'id' | 'media' | 'meta'>) {
  const id = note.id;
  const seen = useSyncExternalStore(measured.subscribe, () => measured.get().get(id));
  return sizeFrom(note, seen);
}

/* ---- writes, shared by the body and the actions ---- */

function fileTitle(name: string): string {
  return name
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .slice(0, 100);
}

/** Downscale and store an image file. Resolves an error message, or null on success. */
async function applyImageFile(
  noteId: string,
  env: IdeaNodeEnv,
  file: File,
): Promise<string | null> {
  try {
    const prepared = await prepareBoardImage(file);
    const board = env.board();
    if (!board.canEdit) return 'This board is read-only.';
    board.checkpoint();
    // The document refuses a picture the room has no space left for.
    if (!board.setNoteMedia(noteId, prepared.dataUrl))
      return 'That image could not be saved — if the board is full, use an image link instead.';
    board.setNoteMeta(noteId, { w: prepared.width, h: prepared.height });
    const note = board.notes?.find((candidate) => candidate.id === noteId);
    const title = fileTitle(file.name);
    if (note && !note.title.trim() && title) board.updateNote(noteId, { title });
    env.notify(
      prepared.resized
        ? `Image added — resized to ${prepared.width}×${prepared.height}`
        : 'Image added',
    );
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'The image could not be added.';
  }
}

/** Point the card at an image link. Returns an error message, or null on success. */
function applyImageUrl(noteId: string, board: IdeaBoardApi, raw: string): string | null {
  const url = raw.trim();
  if (!IMAGE_LINK.test(url) && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(url)) {
    return 'Use an image link that starts with https://';
  }
  if (!board.canEdit) return 'This board is read-only.';
  board.checkpoint();
  if (!board.setNoteMedia(noteId, url)) return 'That link cannot be used as an image.';
  board.setNoteMeta(noteId, { w: null, h: null });
  return null;
}

function removeImage(noteId: string, board: IdeaBoardApi): void {
  board.checkpoint();
  board.setNoteMedia(noteId, '');
  board.setNoteMeta(noteId, { w: null, h: null });
}

function cardChrome(note: IdeaNote, board: IdeaBoardApi): number {
  const linked = (board.links ?? []).some(
    (link) => link.source === note.id || link.target === note.id,
  );
  const metaRow = note.tags.length > 0 || !!note.assignee || note.votes.length > 0 || linked;
  return (
    HEADER_HEIGHT +
    CARD_BORDER +
    (metaRow ? META_ROW_HEIGHT : 0) +
    (imageCaptionOf(note) ? CAPTION_HEIGHT : 0)
  );
}

function fitCardToImage(note: IdeaNote, board: IdeaBoardApi, env: IdeaNodeEnv): void {
  const size = imageSizeOf(note);
  if (!size) {
    env.notify('The image size is not known yet');
    return;
  }
  const next = fittedImageCardSize(
    { width: note.width ?? IMAGE_SIZE.width, height: note.height ?? IMAGE_SIZE.height },
    size,
    cardChrome(note, board),
  );
  board.checkpoint();
  board.updateNote(note.id, next);
}

/** A linked sketch card drawn over this picture (the sketch renders it underneath). */
function annotateImage(note: IdeaNote, env: IdeaNodeEnv): void {
  const size = imageSizeOf(note);
  const cardWidth = note.width ?? IMAGE_SIZE.width;
  const cardHeight = note.height ?? IMAGE_SIZE.height;
  const aspect = size
    ? size.height / size.width
    : Math.max(0.3, (cardHeight - HEADER_HEIGHT) / cardWidth);
  // The new sketch is linked, so it gets a meta row under the canvas.
  const chrome = HEADER_HEIGHT + META_ROW_HEIGHT + CARD_BORDER;
  const fitted = fittedImageCardSize(
    { width: SKETCH_CARD_WIDTH, height: 0 },
    { width: 1, height: aspect },
    chrome,
    { minWidth: 440, minHeight: 320, maxHeight: 800 },
  );
  const id = env.addLinked(
    note.id,
    {
      kind: 'whiteboard',
      title: `Notes on ${note.title.trim() || 'image'}`.slice(0, 100),
      color: note.color,
      width: fitted.width,
      height: fitted.height,
      meta: { under: note.id, underAspect: Number(aspect.toFixed(4)), grid: false },
    },
    { side: 'right', label: 'annotates' },
  );
  if (id) env.notify('Sketch over the image — double-click the new card to draw');
}

/* ---- lightbox ---- */

function ImageLightbox({ note, onClose }: { note: IdeaNote; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const size = useImageSize(note);
  const title = note.title.trim() || 'Image';
  const caption = imageCaptionOf(note);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        trapDialogTab(event, dialogRef.current);
        return;
      }
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus({ preventScroll: true });
    };
  }, []);

  // The portal sits outside the card in the DOM but not in React's tree:
  // keep its presses from reaching the card (drag, select) or the board.
  const stop = (event: SyntheticEvent) => event.stopPropagation();
  return createPortal(
    <div
      ref={dialogRef}
      className="idea-image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Image: ${title}`}
      onPointerDown={stop}
      onDoubleClick={stop}
      onWheel={stop}
      onKeyDown={stop}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <figure className="idea-image-lightbox__figure">
        <img
          className="idea-image-lightbox__img"
          src={note.media}
          alt={imageAltOf(note) || title}
          referrerPolicy="no-referrer"
        />
        <figcaption className="idea-image-lightbox__caption">
          {caption || title}
          {size ? (
            <span>
              {' '}
              · {size.width}×{size.height}
            </span>
          ) : null}
        </figcaption>
      </figure>
      <button
        tabIndex={0}
        ref={closeRef}
        type="button"
        className="idea-image-lightbox__close"
        aria-label="Close image"
        title="Close (Esc)"
        onClick={onClose}
      >
        <XIcon size={18} aria-hidden />
      </button>
    </div>,
    document.body,
  );
}

/* ---- inline editor (double-click / Enter) ---- */

interface ImageEditorProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  onUpload: () => void;
  onDone: () => void;
}

function ImageEditor({ note, board, onUpload, onDone }: ImageEditorProps) {
  // The link is seeded once; caption and alt follow a teammate's edit while
  // open (caret kept), so a keystroke here never writes their old text back.
  const [url, setUrl] = useState(() => (isLink(note.media) ? note.media : ''));
  const [urlError, setUrlError] = useState('');
  const urlRef = useRef<HTMLInputElement>(null);
  const captionRef = useRef<HTMLInputElement>(null);
  const altRef = useRef<HTMLInputElement>(null);
  const { draft: caption, change: changeCaption } = useIdeaNoteDraft(
    typeof note.meta.caption === 'string' ? note.meta.caption.slice(0, CAPTION_MAX) : '',
    (value) => board.setNoteMeta(note.id, { caption: value.trim() ? value : null }),
    captionRef,
  );
  const { draft: alt, change: changeAlt } = useIdeaNoteDraft(
    typeof note.meta.alt === 'string' ? note.meta.alt.slice(0, ALT_MAX) : '',
    (value) => board.setNoteMeta(note.id, { alt: value.trim() ? value : null }),
    altRef,
  );
  const fit = imageFitOf(note);
  const hasImage = !!note.media;
  const firstField = useRef<'url' | 'caption'>(hasImage ? 'caption' : 'url');

  useEffect(() => {
    (firstField.current === 'caption' ? captionRef : urlRef).current?.focus();
  }, []);

  // A link the person typed is kept however the editor closes: Done, Esc, or
  // deselecting the card. Only a typed one: Remove, Replace, a paste or a
  // teammate's change while the form is open must not be undone by the seed.
  // The latest values in a ref, so the unmount flush never runs early on a re-render.
  const typed = useRef(false);
  const pending = useRef({ url, media: note.media, id: note.id, board });
  pending.current = { url, media: note.media, id: note.id, board };
  const commitUrl = (): string | null => {
    const current = pending.current;
    const next = current.url.trim();
    if (!typed.current || !next || next === current.media) return null;
    const error = applyImageUrl(current.id, current.board, next);
    if (!error) {
      current.media = next;
      typed.current = false;
    }
    return error;
  };
  const commitRef = useRef(commitUrl);
  commitRef.current = commitUrl;
  useEffect(() => () => void commitRef.current(), []);

  const submitUrl = () => setUrlError(commitUrl() ?? '');
  const finish = () => {
    const error = commitUrl();
    if (error) {
      setUrlError(error);
      urlRef.current?.focus();
      return;
    }
    onDone();
  };

  const stop = (event: SyntheticEvent) => event.stopPropagation();
  const onKeyDown = (event: ReactKeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onDone();
    }
  };

  return (
    <form
      className="idea-image__editor nodrag"
      aria-label="Image details"
      // Validation is ours (commitUrl), so the browser never blocks Done.
      noValidate
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      <div className="idea-image__field">
        <label htmlFor={`idea-image-url-${note.id}`}>Link</label>
        <input
          ref={urlRef}
          id={`idea-image-url-${note.id}`}
          className="idea-image__input"
          type="url"
          inputMode="url"
          placeholder="https://… image link"
          value={url}
          aria-invalid={!!urlError || undefined}
          onChange={(event) => {
            typed.current = true;
            setUrl(event.target.value);
            setUrlError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submitUrl();
            }
          }}
        />
        <button
          tabIndex={0}
          type="button"
          className="idea-image__btn"
          disabled={!url.trim() || url.trim() === note.media}
          onClick={submitUrl}
        >
          Set
        </button>
      </div>
      {urlError ? (
        <p className="idea-image__error" role="alert">
          {urlError}
        </p>
      ) : null}
      <div className="idea-image__field">
        <label htmlFor={`idea-image-caption-${note.id}`}>Caption</label>
        <input
          ref={captionRef}
          id={`idea-image-caption-${note.id}`}
          className="idea-image__input"
          maxLength={CAPTION_MAX}
          placeholder="Shown under the image"
          value={caption}
          onFocus={() => board.checkpoint()}
          onChange={(event) => changeCaption(event.target.value.slice(0, CAPTION_MAX))}
        />
      </div>
      <div className="idea-image__field">
        <label htmlFor={`idea-image-alt-${note.id}`}>Alt text</label>
        <input
          ref={altRef}
          id={`idea-image-alt-${note.id}`}
          className="idea-image__input"
          maxLength={ALT_MAX}
          placeholder="Describe it for screen readers"
          value={alt}
          onFocus={() => board.checkpoint()}
          onChange={(event) => changeAlt(event.target.value.slice(0, ALT_MAX))}
        />
      </div>
      <div className="idea-image__row">
        <div className="idea-image__seg" role="group" aria-label="Image fit">
          {(
            [
              ['contain', 'Whole'],
              ['cover', 'Fill'],
            ] as const
          ).map(([value, label]) => (
            <button
              tabIndex={!hasImage ? -1 : 0}
              key={value}
              type="button"
              aria-pressed={fit === value}
              title={value === 'cover' ? 'Fill the card (crops the edges)' : 'Show the whole image'}
              disabled={!hasImage}
              onClick={() => {
                board.checkpoint();
                board.setNoteMeta(note.id, { fit: value });
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          tabIndex={0}
          type="button"
          className="idea-image__btn"
          onClick={onUpload}
          title="Upload a file"
        >
          <ImageUpIcon size={12} aria-hidden /> {hasImage ? 'Replace' : 'Upload'}
        </button>
        <button
          tabIndex={!hasImage ? -1 : 0}
          type="button"
          className="idea-image__btn idea-image__btn--icon"
          aria-label="Remove image"
          title="Remove image"
          disabled={!hasImage}
          onClick={() => removeImage(note.id, board)}
        >
          <Trash2Icon size={12} aria-hidden />
        </button>
        <span className="idea-image__spacer" />
        <button tabIndex={0} type="submit" className="idea-image__btn idea-image__btn--primary">
          <CheckIcon size={12} aria-hidden /> Done
        </button>
      </div>
      <small className="idea-image__hint">Paste or drop an image onto the card to replace it</small>
    </form>
  );
}

/* ---- body ---- */

function imageFileFrom(list: FileList | readonly File[] | null | undefined): File | null {
  return Array.from(list ?? []).find((file) => file.type.startsWith('image/')) ?? null;
}

export function IdeaImageCardBody({
  note,
  board,
  env,
  editing,
  setEditing,
  selected,
}: IdeaNodeBodyProps) {
  const media = note.media;
  const fit = imageFitOf(note);
  const caption = imageCaptionOf(note);
  const title = note.title.trim() || 'Image';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The failed media string itself: a fix anywhere in the link retries it.
  const [failedMedia, setFailedMedia] = useState('');
  const [dropping, setDropping] = useState(false);
  // A boolean snapshot: opening one card's lightbox re-renders that card, not every image.
  const lightboxOpen = useSyncExternalStore(lightbox.subscribe, () => lightbox.get() === note.id);
  const broken = !!media && failedMedia === media;
  const rootRef = useRef<HTMLDivElement>(null);
  /** Done or Esc: leave edit mode and hand focus back to the card. */
  const finishEditing = () => {
    setEditing(false);
    focusCard(rootRef.current);
  };

  const addFile = async (file: File) => {
    setBusy(true);
    setError('');
    const message = await applyImageFile(note.id, env, file);
    setBusy(false);
    if (message) setError(message);
  };
  const addFileRef = useRef(addFile);
  addFileRef.current = addFile;

  const upload = () => {
    void pickBoardImageFile().then((file) => (file ? addFileRef.current(file) : undefined));
  };

  const setUrl = (url: string) => {
    const message = applyImageUrl(note.id, board, url);
    setError(message ?? '');
  };
  const setUrlRef = useRef(setUrl);
  setUrlRef.current = setUrl;

  // The lightbox and size stores outlive the card: close and forget it when the card goes
  // (the lightbox also closes when its picture does).
  const noteId = note.id;
  useEffect(() => {
    if (!media && lightbox.get() === noteId) lightbox.set(null);
  }, [media, noteId]);
  useEffect(
    () => () => {
      if (lightbox.get() === noteId) lightbox.set(null);
      forgetSize(noteId);
    },
    [noteId],
  );

  // Leave edit mode when the card loses selection or the board turns read-only.
  useEffect(() => {
    if (editing && (!selected || !board.canEdit)) setEditing(false);
  }, [editing, selected, board.canEdit, setEditing]);

  const exitRef = useRef(finishEditing);
  exitRef.current = finishEditing;
  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // An Escape meant for a dialog over the board (settings, a reader) is the dialog's.
      if ((event.target as Element | null)?.closest?.('[role="dialog"], [aria-modal="true"]'))
        return;
      event.preventDefault();
      event.stopPropagation();
      exitRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editing]);

  // Paste: while editing, an image or an image link fills this card; a
  // selected empty card also takes a pasted image instead of the board
  // spawning a new card.
  const pasteActive = board.canEdit && (editing || (selected && !media));
  useEffect(() => {
    if (!pasteActive) return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as Element | null;
      const inField = !!target?.closest?.('input, textarea, [contenteditable="true"]');
      // A selected empty card takes a pasted picture, but not one meant for a
      // field somewhere else on the page (a title, a comment, the search box).
      if (!editing && inField) return;
      const file = imageFileFrom(event.clipboardData?.files);
      if (file) {
        event.preventDefault();
        event.stopPropagation();
        void addFileRef.current(file);
        return;
      }
      if (!editing || inField) return;
      const text = event.clipboardData?.getData('text/plain').trim() ?? '';
      if (IMAGE_LINK.test(text)) {
        event.preventDefault();
        event.stopPropagation();
        setUrlRef.current(text);
      }
    };
    window.addEventListener('paste', onPaste, true);
    return () => window.removeEventListener('paste', onPaste, true);
  }, [pasteActive, editing]);

  const acceptsDrop = (event: DragEvent) =>
    board.canEdit &&
    Array.from(event.dataTransfer?.types ?? []).some(
      (type) => type === 'Files' || type === 'text/uri-list',
    );

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!acceptsDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    if (!dropping) setDropping(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    setDropping(false);
    if (!board.canEdit) return;
    const file = imageFileFrom(event.dataTransfer?.files);
    const link = (event.dataTransfer?.getData('text/uri-list') ?? '')
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (!file && !link) return;
    // Handled here: the board would otherwise make a new image card.
    event.preventDefault();
    event.stopPropagation();
    if (file) void addFile(file);
    else if (link) setUrl(link);
  };

  return (
    <div
      ref={rootRef}
      className="idea-image"
      data-fit={fit}
      data-empty={!media || undefined}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {media && !broken ? (
        <div className="idea-image__frame">
          <img
            className="idea-image__img"
            src={media}
            alt={imageAltOf(note) || title}
            draggable={false}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalWidth && naturalHeight)
                recordSize(note.id, media, naturalWidth, naturalHeight);
            }}
            onError={() => setFailedMedia(media)}
            onDoubleClick={() => {
              if (!board.canEdit) openImageLightbox(note.id);
            }}
          />
          <button
            tabIndex={0}
            type="button"
            className="idea-image__view"
            aria-label={`View ${title} full size`}
            title="View full size"
            onClick={(event) => {
              event.stopPropagation();
              openImageLightbox(note.id);
            }}
          >
            <Maximize2Icon size={12} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="idea-image__empty">
          {broken ? (
            <ImageOffIcon size={22} aria-hidden />
          ) : (
            <ImagePlusIcon size={22} aria-hidden />
          )}
          <span>
            {broken
              ? 'The image could not load.'
              : board.canEdit
                ? 'Drop, paste or upload an image'
                : 'No image yet.'}
          </span>
          {board.canEdit ? (
            <span className="idea-image__actions">
              <button
                tabIndex={0}
                type="button"
                className="idea-image__btn idea-image__btn--primary"
                onClick={upload}
              >
                <ImageUpIcon size={12} aria-hidden /> {broken ? 'Replace' : 'Upload'}
              </button>
              {broken ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-image__btn"
                  onClick={() => removeImage(note.id, board)}
                >
                  <Trash2Icon size={12} aria-hidden /> Remove
                </button>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-image__btn"
                  onClick={() => setEditing(true)}
                >
                  <LinkIcon size={12} aria-hidden /> Link
                </button>
              )}
            </span>
          ) : null}
        </div>
      )}
      {caption && media && !broken ? (
        <p className="idea-image__caption" title={caption}>
          {caption}
        </p>
      ) : null}
      {dropping ? (
        <div className="idea-image__overlay idea-image__overlay--drop">
          {media ? 'Drop to replace' : 'Drop to add'}
        </div>
      ) : null}
      {busy ? (
        <div className="idea-image__overlay" role="status">
          Preparing image…
        </div>
      ) : null}
      {error ? (
        <p className="idea-image__error idea-image__error--floating" role="alert">
          {error}
          <button
            tabIndex={0}
            type="button"
            aria-label="Dismiss"
            onClick={(event) => {
              event.stopPropagation();
              setError('');
            }}
          >
            <XIcon size={11} aria-hidden />
          </button>
        </p>
      ) : null}
      {editing && board.canEdit ? (
        <ImageEditor note={note} board={board} onUpload={upload} onDone={finishEditing} />
      ) : null}
      {lightboxOpen && media ? (
        <ImageLightbox note={note} onClose={() => lightbox.set(null)} />
      ) : null}
    </div>
  );
}

function ImageBadge({ note }: IdeaNodeBodyProps) {
  const size = useImageSize(note);
  return size ? (
    <span className="idea-node__chip" title="Image size in pixels">
      {size.width}×{size.height}
    </span>
  ) : null;
}

function imageActions({
  note,
  board,
  env,
  editing,
  setEditing,
}: IdeaNodeBodyProps): IdeaNodeAction[] {
  const media = note.media;
  const hasImage = !!media;
  const title = note.title.trim() || 'Image';
  const fit = imageFitOf(note);
  const caption = imageCaptionOf(note);
  const size = imageSizeOf(note);
  return [
    {
      id: 'upload',
      label: hasImage ? 'Replace image' : 'Upload image',
      icon: ImageUpIcon,
      group: 'edit',
      primary: true,
      disabled: !board.canEdit,
      run: () =>
        void pickBoardImageFile().then(async (file) => {
          if (!file) return;
          const message = await applyImageFile(note.id, env, file);
          if (message) env.notify(message);
        }),
    },
    {
      id: 'view',
      label: 'View full size',
      icon: Maximize2Icon,
      group: 'edit',
      primary: true,
      disabled: !hasImage,
      run: () => openImageLightbox(note.id),
    },
    {
      id: 'annotate',
      label: 'Annotate in a sketch',
      icon: PenLineIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit || !hasImage,
      run: () => annotateImage(note, env),
    },
    {
      id: 'image-details',
      label: editing ? 'Close image details' : 'Link, caption & alt text',
      icon: CaptionsIcon,
      group: 'edit',
      shortcut: 'Enter',
      active: editing,
      disabled: !board.canEdit,
      run: () => setEditing(!editing),
    },
    {
      id: 'fit',
      label: fit === 'cover' ? 'Show the whole image' : 'Fill the card (crop)',
      icon: fit === 'cover' ? ShrinkIcon : CropIcon,
      group: 'edit',
      disabled: !board.canEdit || !hasImage,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { fit: fit === 'cover' ? 'contain' : 'cover' });
      },
    },
    {
      id: 'fit-card',
      label: 'Fit card to image',
      icon: RatioIcon,
      group: 'edit',
      disabled: !board.canEdit || !size,
      run: () => fitCardToImage(note, board, env),
    },
    {
      id: 'download',
      label: 'Download image',
      icon: DownloadIcon,
      group: 'share',
      disabled: !hasImage,
      run: () => downloadBoardFile(media, boardFileName(title, mediaExtension(media), 'image')),
    },
    {
      // Not 'copy-link': that id is a Studio link, hidden from candidates.
      id: 'copy-image-link',
      label: 'Copy image link',
      icon: Link2Icon,
      group: 'share',
      disabled: !isLink(media),
      run: () =>
        void copyTextToClipboard(media).then((ok) =>
          env.notify(ok ? 'Image link copied' : 'Could not reach the clipboard'),
        ),
    },
    {
      id: 'agenda',
      label: 'Add to agenda',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'agenda', text: `Look at: ${title}` }] },
          'Added to the session agenda',
        ),
    },
    {
      id: 'retro',
      label: 'Share to retro',
      icon: StickyNoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'retro-card', text: caption ? `${title} — ${caption}` : title }] },
          'Added to the retro board',
        ),
    },
    {
      id: 'remove',
      label: 'Remove image',
      icon: ImageOffIcon,
      group: 'edit',
      danger: true,
      disabled: !board.canEdit || !hasImage,
      run: () => removeImage(note.id, board),
    },
  ];
}

const FIT_OPTIONS = [
  { value: 'contain', label: 'Whole' },
  { value: 'cover', label: 'Fill' },
] as const;

function ImageSettings({ note, board }: IdeaNodeBodyProps) {
  const disabled = !board.canEdit;
  const write = (patch: Record<string, string | null>) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  const size = imageSizeOf(note);
  return (
    <>
      <SettingsRow label="Fit" hint="Fill crops the edges to cover the card">
        <SettingsSegmented<ImageFit>
          label="Image fit"
          value={imageFitOf(note)}
          options={FIT_OPTIONS}
          disabled={disabled}
          onChange={(fit) => write({ fit })}
        />
      </SettingsRow>
      <SettingsRow label="Caption" hint="Shown under the image">
        <SettingsText
          label="Caption"
          value={imageCaptionOf(note)}
          disabled={disabled}
          maxLength={CAPTION_MAX}
          placeholder="None"
          onCommit={(caption) => write({ caption: caption.trim() ? caption.trim() : null })}
        />
      </SettingsRow>
      <SettingsRow label="Alt text" hint="Read out by screen readers">
        <SettingsText
          label="Alt text"
          value={imageAltOf(note)}
          disabled={disabled}
          maxLength={ALT_MAX}
          placeholder={note.title.trim() || 'Describe the image'}
          onCommit={(alt) => write({ alt: alt.trim() ? alt.trim() : null })}
        />
      </SettingsRow>
      <SettingsRow label="Source">
        <span className="idea-settings__value">
          {!note.media ? 'No image yet' : isLink(note.media) ? 'Linked image' : 'Uploaded image'}
          {size ? ` · ${size.width}×${size.height}` : ''}
        </span>
      </SettingsRow>
    </>
  );
}

export const IMAGE_NODE: IdeaNodeKindModule = {
  kind: 'image',
  label: 'Image',
  icon: ImageIcon,
  size: IMAGE_SIZE,
  minSize: { width: 160, height: 120 },
  Body: IdeaImageCardBody,
  Badge: ImageBadge,
  Settings: ImageSettings,
  actions: imageActions,
  edit: 'inline',
  summary: (note) => {
    const text = [imageCaptionOf(note), imageAltOf(note)].filter(Boolean).join(' — ');
    if (text) return text;
    if (!note.media) return 'No image yet';
    return isLink(note.media) ? note.media : 'Uploaded image';
  },
};
