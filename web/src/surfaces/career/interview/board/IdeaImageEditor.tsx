import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ImageUpIcon, Trash2Icon, XIcon } from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';
import { trapDialogTab, useIdeaNoteDraft } from './ideaCardBodyKit';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  ALT_MAX,
  applyImageUrl,
  CAPTION_MAX,
  imageAltOf,
  imageCaptionOf,
  imageFitOf,
  isImageLink,
  removeImage,
  useImageSize,
} from './ideaImageStore';

export function ImageLightbox({ note, onClose }: { note: IdeaNote; onClose: () => void }) {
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

export function ImageEditor({
  note,
  board,
  onUpload,
  onDone,
}: {
  note: IdeaNote;
  board: IdeaBoardApi;
  onUpload: () => void;
  onDone: () => void;
}) {
  const [url, setUrl] = useState(() => (isImageLink(note.media) ? note.media : ''));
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
      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      typed.current = false;
      onDone();
    }
  };

  return (
    <form
      className="idea-image__editor nodrag"
      aria-label="Image details"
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
