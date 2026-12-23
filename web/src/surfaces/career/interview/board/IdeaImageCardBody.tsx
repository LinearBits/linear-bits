/**
 * Image node kind. The picture lives in `note.media` (a data URL or an
 * http(s) link — never `body`, which is capped for text); per-card settings
 * live in `meta`: `fit` (contain | cover), `caption`, `alt`, and `w`/`h` (pixel
 * size, written when a file is uploaded). Upload, paste, drop or link a
 * picture; big files are downscaled in the browser before they are shared.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import {
  CaptionsIcon,
  ClipboardListIcon,
  CropIcon,
  DownloadIcon,
  ImageOffIcon,
  ImagePlusIcon,
  ImageUpIcon,
  ImageIcon,
  LinkIcon,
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
import { focusCard } from './ideaCardBodyKit';
import {
  boardFileName,
  downloadBoardFile,
  mediaExtension,
  pickBoardImageFile,
} from './ideaBoardImage';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSegmented, SettingsText } from './IdeaSettingsControls';
import {
  ALT_MAX,
  annotateImage,
  applyImageFile,
  applyImageUrl,
  CAPTION_MAX,
  fitCardToImage,
  forgetImageSize,
  IMAGE_LINK,
  IMAGE_SIZE,
  imageAltOf,
  imageCaptionOf,
  imageFitOf,
  imageLightbox,
  imageSizeOf,
  isImageLink,
  openImageLightbox,
  recordImageSize,
  removeImage,
  useImageSize,
  type ImageFit,
} from './ideaImageStore';
import { ImageEditor, ImageLightbox } from './IdeaImageEditor';
import './idea-node-image.css';

export type { ImageFit };

const isLink = isImageLink;
const lightbox = imageLightbox;
const recordSize = recordImageSize;
const forgetSize = forgetImageSize;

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
