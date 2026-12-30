import { useEffect, useId, useRef, useState } from 'react';
import type { NodeViewProps } from '@tiptap/react';
import { apiUrl } from '@linearbits/shared/api/request';
import {
  isHttpsUrl,
  isLessonEmbedProvider,
  isLessonImageUrl,
  isLessonMediaUrl,
  isSafeEmbedUrl,
  LESSON_EMBED_PROVIDERS,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';
import { SCENE_IMAGE_ACCEPT } from '../memory/sceneImageUpload';
import { LESSON_MEDIA_ACCEPT, type LessonMediaType } from './lessonMediaApi';
import { LessonBlockFrame } from './LessonBlockViews';
import {
  deriveEmbedUrl,
  IMAGE_HINT,
  IMAGE_REJECTED,
  isValidImageInput,
  isValidMediaInput,
  MEDIA_HINT,
  MEDIA_REJECTED,
  uploadLessonImageFile,
  uploadLessonMediaFile,
  useSaveBlockRegistry,
  validateSingleFile,
} from './lessonUploadHelpers';

function useBlockedState(blocked: boolean): void {
  const blockKey = useId();
  const { setBlocked } = useSaveBlockRegistry();

  useEffect(() => {
    setBlocked(blockKey, blocked);
  }, [blockKey, blocked, setBlocked]);

  useEffect(() => () => setBlocked(blockKey, false), [blockKey, setBlocked]);
}

function useDropTargetFiles(disabled: boolean, onFiles: (files: FileList) => void) {
  const [dragging, setDragging] = useState(false);

  return {
    dragging,
    dropHandlers: {
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (disabled || !Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDragging(true);
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        setDragging(false);
        if (!event.dataTransfer?.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        onFiles(event.dataTransfer.files);
      },
      onPaste: (event: React.ClipboardEvent<HTMLElement>) => {
        if (!event.clipboardData?.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        onFiles(event.clipboardData.files);
      },
    },
  };
}

export function LessonImageView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const url = typeof node.attrs.url === 'string' ? node.attrs.url : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const withBorder = node.attrs.withBorder === true;
  const withBackground = node.attrs.withBackground === true;
  const stretched = node.attrs.stretched === true;

  const [typedUrl, setTypedUrl] = useState(url);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setTypedUrl(url);
  }, [url]);

  const invalidTyped = Boolean(typedUrl.trim()) && !isValidImageInput(typedUrl);
  useBlockedState(uploading || Boolean(uploadError) || invalidTyped);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || uploading) return;
    let file: File;
    try {
      file = validateSingleFile(files, 'image');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Choose one image at a time.';
      setUploadError(msg);
      setStatus({ text: msg, bad: true });
      return;
    }
    setUploadError(null);
    setUploading(true);
    setStatus({ text: 'Uploading image… Save will wait for it.', bad: false });
    try {
      const src = await uploadLessonImageFile(file);
      setTypedUrl(src);
      updateAttributes({ url: src });
      setStatus({ text: 'Image uploaded. Save the lesson to publish it.', bad: false });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Image could not be uploaded.';
      setUploadError(msg);
      setStatus({ text: msg, bad: true });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUrlChange = (raw: string) => {
    setTypedUrl(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setUploadError(null);
      setStatus(null);
      updateAttributes({ url: '' });
      return;
    }
    if (!isLessonImageUrl(trimmed)) {
      setStatus({ text: IMAGE_REJECTED, bad: true });
      return;
    }
    setUploadError(null);
    setStatus(null);
    updateAttributes({ url: trimmed });
  };

  const { dragging, dropHandlers } = useDropTargetFiles(uploading, (files) => {
    void handleFiles(files);
  });

  const resolvedSrc =
    url && isLessonImageUrl(url) ? (url.startsWith('/api/') ? apiUrl(url) : url) : '';
  const noteText = status?.text ?? (invalidTyped ? IMAGE_REJECTED : IMAGE_HINT);
  const noteBad = Boolean(status?.bad || invalidTyped);

  return (
    <LessonBlockFrame
      title="Image"
      className={dragging ? 'le-block le-image-dragging' : 'le-block'}
      onDelete={deleteNode}
    >
      <div className="le-stack" {...dropHandlers}>
        {resolvedSrc ? (
          <div className="le-image-preview">
            <img
              src={resolvedSrc}
              alt={alt || caption || 'Lesson diagram'}
              className={withBorder ? 'le-image--bordered' : undefined}
            />
          </div>
        ) : null}
        <button
          type="button"
          className="le-addbtn"
          tabIndex={uploading ? -1 : 0}
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? 'Uploading image…' : 'Choose image…'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          disabled={uploading}
          accept={SCENE_IMAGE_ACCEPT}
          aria-label="Upload lesson image"
          onChange={(event) => {
            void handleFiles(event.target.files);
          }}
        />
        <label className="le-field">
          <span className="le-label">Image URL</span>
          <input
            className="le-input"
            aria-label="Image URL"
            value={typedUrl}
            spellCheck={false}
            placeholder="https://…/diagram.png"
            onChange={(event) => handleUrlChange(event.target.value)}
          />
        </label>
        <input
          className="le-input"
          aria-label="Image caption"
          value={caption}
          placeholder="Caption (optional)"
          onChange={(event) => updateAttributes({ caption: event.target.value })}
        />
        <div className="le-checks">
          <label className="le-check">
            <input
              type="checkbox"
              checked={withBorder}
              onChange={(event) => updateAttributes({ withBorder: event.target.checked })}
            />
            <span>Border</span>
          </label>
          <label className="le-check">
            <input
              type="checkbox"
              checked={withBackground}
              onChange={(event) => updateAttributes({ withBackground: event.target.checked })}
            />
            <span>Background</span>
          </label>
          <label className="le-check">
            <input
              type="checkbox"
              checked={stretched}
              onChange={(event) => updateAttributes({ stretched: event.target.checked })}
            />
            <span>Stretched</span>
          </label>
        </div>
        <div role="status" className={noteBad ? 'le-note le-note--bad' : 'le-note'}>
          {noteText}
        </div>
      </div>
    </LessonBlockFrame>
  );
}

export function LessonMediaView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaType: LessonMediaType = node.attrs.mediaType === 'audio' ? 'audio' : 'video';
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';

  const [typedSrc, setTypedSrc] = useState(src);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setTypedSrc(src);
  }, [src]);

  const invalidTyped = Boolean(typedSrc.trim()) && !isValidMediaInput(typedSrc);
  useBlockedState(uploading || Boolean(uploadError) || invalidTyped);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || uploading) return;
    let file: File;
    try {
      file = validateSingleFile(files, 'media file');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Choose one media file per lesson block.';
      setUploadError(msg);
      setStatus({ text: msg, bad: true });
      return;
    }
    setUploadError(null);
    setUploading(true);
    setStatus({ text: 'Uploading media… Save will wait for it.', bad: false });
    try {
      const media = await uploadLessonMediaFile(file);
      setTypedSrc(media.src);
      updateAttributes({ src: media.src, mediaType: media.mediaType });
      setStatus({ text: 'Media uploaded. Save the lesson to publish it.', bad: false });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Media could not be uploaded.';
      setUploadError(msg);
      setStatus({ text: msg, bad: true });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSrcChange = (raw: string) => {
    setTypedSrc(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setUploadError(null);
      setStatus(null);
      updateAttributes({ src: '' });
      return;
    }
    if (!isLessonMediaUrl(trimmed)) {
      setStatus({ text: MEDIA_REJECTED, bad: true });
      return;
    }
    setUploadError(null);
    setStatus(null);
    updateAttributes({ src: trimmed });
  };

  const { dragging, dropHandlers } = useDropTargetFiles(uploading, (files) => {
    void handleFiles(files);
  });

  const resolvedMedia =
    src && isLessonMediaUrl(src) ? (src.startsWith('/uploads/') ? apiUrl(src) : src) : '';
  const defaultStatus = resolvedMedia ? 'Preview this media before saving the lesson.' : MEDIA_HINT;
  const noteText = status?.text ?? (invalidTyped ? MEDIA_REJECTED : defaultStatus);
  const noteBad = Boolean(status?.bad || invalidTyped);

  return (
    <LessonBlockFrame
      title="Video / audio"
      className={dragging ? 'le-media le-media-dragging' : 'le-media'}
      onDelete={deleteNode}
    >
      <div className="le-stack" {...dropHandlers}>
        <label className="le-field">
          <span className="le-label">Media type</span>
          <select
            className="le-select"
            aria-label="Media type"
            value={mediaType}
            onChange={(event) =>
              updateAttributes({ mediaType: event.target.value === 'audio' ? 'audio' : 'video' })
            }
          >
            <option value="video">Video</option>
            <option value="audio">Audio</option>
          </select>
        </label>
        <button
          type="button"
          className="le-addbtn"
          tabIndex={uploading ? -1 : 0}
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? 'Uploading media…' : 'Choose video or audio…'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          disabled={uploading}
          accept={LESSON_MEDIA_ACCEPT}
          aria-label="Upload lesson video or audio"
          onChange={(event) => {
            void handleFiles(event.target.files);
          }}
        />
        <label className="le-field">
          <span className="le-label">Media URL</span>
          <input
            className="le-input"
            aria-label="Media URL"
            value={typedSrc}
            spellCheck={false}
            placeholder="https://… or upload a file"
            onChange={(event) => handleSrcChange(event.target.value)}
          />
        </label>
        <input
          className="le-input"
          aria-label="Media caption"
          value={caption}
          placeholder="Optional caption"
          onChange={(event) => updateAttributes({ caption: event.target.value })}
        />
        {resolvedMedia ? (
          <div className="le-media-preview">
            {mediaType === 'audio' ? (
              <audio controls preload="metadata" src={resolvedMedia} />
            ) : (
              <video controls preload="metadata" src={resolvedMedia} />
            )}
          </div>
        ) : null}
        <div role="status" className={noteBad ? 'le-note le-note--bad' : 'le-note'}>
          {noteText}
        </div>
      </div>
    </LessonBlockFrame>
  );
}

export function LessonEmbedView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const rawProvider = typeof node.attrs.provider === 'string' ? node.attrs.provider : 'youtube';
  const provider = isLessonEmbedProvider(rawProvider) ? rawProvider : 'youtube';
  const source = typeof node.attrs.source === 'string' ? node.attrs.source : '';
  const embedUrl = typeof node.attrs.embedUrl === 'string' ? node.attrs.embedUrl : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';

  const validSource = !source.trim() || isHttpsUrl(source.trim());
  const validEmbed = !embedUrl.trim() || isSafeEmbedUrl(embedUrl.trim(), provider);
  const canPreview = isHttpsUrl(source.trim()) && isSafeEmbedUrl(embedUrl.trim(), provider);

  return (
    <LessonBlockFrame title="Embed" onDelete={deleteNode}>
      <div className="le-stack">
        <div className="le-bar">
          <label className="le-field">
            <span className="le-label">Provider</span>
            <select
              className="le-select"
              aria-label="Embed provider"
              value={provider}
              onChange={(event) => {
                const next = event.target.value;
                if (!isLessonEmbedProvider(next)) return;
                const derived = deriveEmbedUrl(next, source);
                updateAttributes({
                  provider: next,
                  ...(derived ? { embedUrl: derived } : {}),
                });
              }}
            >
              {LESSON_EMBED_PROVIDERS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <input
            className="le-input"
            aria-label="Embed source URL"
            value={source}
            spellCheck={false}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(event) => {
              const nextSource = event.target.value;
              const derived = deriveEmbedUrl(provider, nextSource);
              updateAttributes({
                source: nextSource,
                ...(derived ? { embedUrl: derived } : {}),
              });
            }}
          />
        </div>
        <label className="le-field">
          <span className="le-label">Embed iframe URL</span>
          <input
            className="le-input"
            aria-label="Embed iframe URL"
            value={embedUrl}
            spellCheck={false}
            placeholder="https://www.youtube.com/embed/…"
            onChange={(event) => updateAttributes({ embedUrl: event.target.value })}
          />
        </label>
        <input
          className="le-input"
          aria-label="Embed caption"
          value={caption}
          placeholder="Caption (optional)"
          onChange={(event) => updateAttributes({ caption: event.target.value })}
        />
        {canPreview ? (
          <div className="embed-tool__content">
            <iframe
              src={embedUrl.trim()}
              title={caption || `${provider} embed`}
              width={typeof node.attrs.width === 'number' ? node.attrs.width : 560}
              height={typeof node.attrs.height === 'number' ? node.attrs.height : 315}
              allowFullScreen
            />
          </div>
        ) : null}
        {!validSource || !validEmbed ? (
          <div className="le-note le-note--bad">
            Use an https source URL and an allowlisted https embed URL for this provider.
          </div>
        ) : null}
      </div>
    </LessonBlockFrame>
  );
}

export function LessonRawView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const html = typeof node.attrs.html === 'string' ? node.attrs.html : '';
  const sanitized = sanitizeLessonHtml(html);

  return (
    <LessonBlockFrame title="HTML" onDelete={deleteNode}>
      <textarea
        className="le-textarea ce-rawtool__textarea"
        aria-label="Safe HTML block"
        value={html}
        spellCheck={false}
        rows={Math.min(Math.max(html.split('\n').length, 4), 16)}
        placeholder="<p>Clean lesson markup…</p>"
        onChange={(event) => updateAttributes({ html: event.target.value })}
      />
      <div className="le-note">
        {sanitized
          ? 'Scripts and event handlers are stripped automatically before save.'
          : 'Enter safe markup (paragraphs, links, tables, lists).'}
      </div>
    </LessonBlockFrame>
  );
}
