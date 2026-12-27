/**
 * Media Block Components
 * Image, Video, Audio, File blocks
 */

import React, { useState, useRef, useEffect } from 'react';
import { safeHref, safeSrc } from '../internal/safeUrl';
import type { BlockComponentProps } from '../types';
import { readFileAsDataUrl, toWebUrlOrWarn } from '../local';
import { decodeHtmlEntities, escapeHtml, stripHtml } from '../serialize';
import { UNTRUSTED_FRAME_SANDBOX, safeImageSrc, untrustedFrameSrc } from './embedFrame';
import {
  ImageIcon as ImageIcon,
  VideoIcon,
  MusicIcon,
  PaperclipIcon,
  FileTextIcon,
  FileJsonIcon,
  BoxIcon,
  Trash2Icon,
  Loader2Icon,
  MaximizeIcon,
  DownloadIcon,
  AlignLeftIcon,
  AlignCenterIcon,
  AlignRightIcon,
} from 'lucide-react';
/**
 * A caption is block content, which every reader (articles, pages, plain text)
 * takes as markup: typed text is stored escaped, so `Vector<int>` stays text.
 */
const captionHtml = (text: string) => escapeHtml(text);
const captionText = (content: string | undefined) => decodeHtmlEntities(content || '');

/**
 * Enhanced Image Block with alignment, resize, and effects
 */
export const ImageBlock = ({ block, onUpdate, onImageUpload }: BlockComponentProps) => {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [resizing, setResizing] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (resizeCleanupRef.current) {
        resizeCleanupRef.current();
        resizeCleanupRef.current = null;
      }
    };
  }, []);

  const storedWidth = typeof block.props?.width === 'number' ? block.props.width : 100;
  // A drag shows its width here and saves once, on release: saving every frame
  // re-rendered the whole editor and restarted its save debounce.
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = dragWidth ?? storedWidth;
  const saveWidth = (next: number) => onUpdate({ props: { ...block.props, width: next } });

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setResizing(true);

    const startX = e.pageX;
    const startWidth = imageRef.current ? imageRef.current.offsetWidth : 0;
    const containerWidth = Math.max(1, containerRef.current?.offsetWidth || 1000);
    const widthAt = (x: number) =>
      Math.min(100, Math.max(10, ((startWidth + (x - startX)) / containerWidth) * 100));

    let rafId: number | null = null;
    let latestX = startX;
    const applyWidth = () => {
      rafId = null;
      setDragWidth(widthAt(latestX));
    };
    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!imageRef.current) return;
      latestX = moveEvent.pageX;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(applyWidth);
    };

    const detachListeners = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('pointercancel', handlePointerCancel);
      resizeCleanupRef.current = null;
    };

    const handlePointerUp = () => {
      detachListeners();
      setResizing(false);
      setDragWidth(null);
      if (latestX !== startX) saveWidth(widthAt(latestX));
    };
    const handlePointerCancel = () => {
      detachListeners();
      setResizing(false);
      setDragWidth(null);
    };

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointercancel', handlePointerCancel);
    // Unmount only detaches listeners/rAF without mutating state or props.
    resizeCleanupRef.current = detachListeners;
  };

  const handleResizeKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = {
      ArrowLeft: -5,
      ArrowDown: -5,
      ArrowRight: 5,
      ArrowUp: 5,
    };
    let next: number | null = null;
    if (e.key in step) next = storedWidth + step[e.key]!;
    else if (e.key === 'Home') next = 10;
    else if (e.key === 'End') next = 100;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    saveWidth(Math.min(100, Math.max(10, next)));
  };

  const imageSrc = safeImageSrc(block.props?.url);

  useEffect(() => {
    setLoading(Boolean(imageSrc));
    setFailed(false);
  }, [imageSrc]);

  const altText =
    (typeof block.props?.alt === 'string' && block.props.alt.trim()) ||
    stripHtml(block.content || '');
  const alignment = (block.props?.align as string) || 'center';
  const alignClass: Record<string, string> = {
    left: 'justify-start',
    center: 'justify-center',
    right: 'justify-end',
  };
  const alignClassStr = alignClass[alignment] || 'justify-center';

  if (!imageSrc) {
    return (
      <div className="h-24 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-3 text-slate-400 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-all cursor-pointer relative my-3 group shadow-sm">
        <div className="flex flex-col items-center gap-1.5">
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 transition-all group-hover:scale-105 shadow-sm">
            <ImageIcon className="w-5 h-5 group-hover:text-blue-500 transition-colors" />
          </div>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Upload Image
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            Drag & drop or click · up to 1 MB
          </span>
        </div>
        <input
          type="file"
          accept="image/*"
          aria-label="Upload image"
          className="absolute inset-0 opacity-0 cursor-pointer"
          onChange={(e) => onImageUpload?.(e)}
        />
      </div>
    );
  }

  return (
    <div className="relative group/image my-3" contentEditable={false} ref={containerRef}>
      <div className={`flex ${alignClassStr}`}>
        <div
          className="relative inline-block"
          style={{
            width: `${width}%`,
            transition: resizing ? 'none' : 'width 0.15s',
          }}
        >
          {loading && (
            <div className="absolute inset-0 bg-slate-100 dark:bg-slate-800 animate-pulse rounded-xl flex items-center justify-center z-10 border border-slate-200 dark:border-slate-700 shadow-md">
              <Loader2Icon className="w-5 h-5 animate-spin text-blue-500" />
            </div>
          )}
          <img
            ref={imageRef}
            src={imageSrc}
            alt={altText}
            loading="lazy"
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
            className={`w-full rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md ${failed ? 'hidden' : ''} ${loading ? 'opacity-0' : 'opacity-100'} transition-all duration-300 ${block.props?.rounded ? 'rounded-xl' : ''} ${block.props?.shadow ? 'shadow-xl' : ''} hover:shadow-lg`}
          />
          {failed && (
            <p role="status" className="p-4 text-sm text-slate-600 dark:text-slate-400">
              This image could not be loaded. Remove it and add it again.
            </p>
          )}
          {!loading && (
            <>
              {/* Image toolbar - Compact */}
              <div className="absolute top-2 end-2 flex gap-0.5 opacity-0 group-hover/image:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-all z-20 bg-white/95 dark:bg-slate-800/95 rounded-lg p-0.5 shadow-lg backdrop-blur-md">
                <button
                  tabIndex={0}
                  onClick={() => onUpdate({ props: { ...block.props, align: 'left' } })}
                  className={`p-1.5 rounded-md transition-all ${alignment === 'left' ? 'bg-blue-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                  title="Left"
                  aria-pressed={alignment === 'left'}
                >
                  <AlignLeftIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  tabIndex={0}
                  onClick={() => onUpdate({ props: { ...block.props, align: 'center' } })}
                  className={`p-1.5 rounded-md transition-all ${alignment === 'center' ? 'bg-blue-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                  title="Center"
                  aria-pressed={alignment === 'center'}
                >
                  <AlignCenterIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  tabIndex={0}
                  onClick={() => onUpdate({ props: { ...block.props, align: 'right' } })}
                  className={`p-1.5 rounded-md transition-all ${alignment === 'right' ? 'bg-blue-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                  title="Right"
                  aria-pressed={alignment === 'right'}
                >
                  <AlignRightIcon className="w-3.5 h-3.5" />
                </button>
                <div className="w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
                <button
                  tabIndex={0}
                  onClick={() => onUpdate({ props: { ...block.props, url: undefined } })}
                  className="p-1.5 rounded-md text-slate-500 hover:bg-red-100 hover:text-red-600 transition-all"
                  title="Remove"
                >
                  <Trash2Icon className="w-3.5 h-3.5" />
                </button>
              </div>
              {/* Resize handle - Enhanced */}
              <div
                role="slider"
                tabIndex={0}
                aria-label="Image width"
                aria-valuemin={10}
                aria-valuemax={100}
                aria-valuenow={Math.round(width)}
                aria-valuetext={`${Math.round(width)}%`}
                className="absolute bottom-2 end-2 cursor-ew-resize touch-none p-1.5 bg-white/95 dark:bg-slate-800/95 rounded-lg shadow-lg opacity-0 group-hover/image:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:scale-110 z-20 backdrop-blur-md"
                onPointerDown={handlePointerDown}
                onKeyDown={handleResizeKey}
                title="Resize"
              >
                <MaximizeIcon className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 transform rotate-90" />
              </div>
            </>
          )}
        </div>
      </div>
      <input
        aria-label="Image caption"
        className="w-full mt-2 text-xs text-center text-slate-500 dark:text-slate-400 bg-transparent border-none focus:ring-0 placeholder:text-slate-300 dark:placeholder:text-slate-600 italic"
        placeholder="Caption..."
        value={captionText(block.content)}
        onChange={(e) => onUpdate({ content: captionHtml(e.target.value) })}
      />
      <input
        aria-label="Image alt text"
        className="w-full mt-1 text-[11px] text-center text-slate-500 dark:text-slate-400 bg-transparent border-none focus:ring-0 placeholder:text-slate-300 dark:placeholder:text-slate-600"
        placeholder="Alt text (what the image shows)..."
        value={typeof block.props?.alt === 'string' ? block.props.alt : ''}
        onChange={(e) => onUpdate({ props: { ...block.props, alt: e.target.value } })}
      />
    </div>
  );
};

/**
 * Enhanced Video Block with multiple providers
 */
export const VideoBlock = ({ block, onUpdate }: BlockComponentProps) => {
  // Local state so the URL input doesn't lose its value on parent re-renders
  const [inputUrl, setInputUrl] = React.useState('');
  const saveUrl = () => {
    const url = toWebUrlOrWarn(inputUrl);
    if (url) onUpdate({ props: { ...block.props, url } });
  };

  const getEmbedUrl = (url: string) => {
    if (!url) return '';
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'youtu.be' ||
        host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtube-nocookie.com' ||
        host.endsWith('.youtube-nocookie.com')
      ) {
        let videoId = parsed.searchParams.get('v') ?? '';
        if (!videoId) {
          const segments = parsed.pathname.split('/').filter(Boolean);
          if (host === 'youtu.be') {
            videoId = segments[0] ?? '';
          } else if (
            segments[0] === 'embed' ||
            segments[0] === 'shorts' ||
            segments[0] === 'live'
          ) {
            videoId = segments[1] ?? '';
          }
        }
        return /^[\w-]{6,64}$/.test(videoId) ? `https://www.youtube.com/embed/${videoId}` : '';
      }
      if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
        const segments = parsed.pathname.split('/').filter(Boolean);
        const videoId = segments[0] === 'video' ? (segments[1] ?? '') : (segments.pop() ?? '');
        return /^\d+$/.test(videoId) ? `https://player.vimeo.com/video/${videoId}` : '';
      }
      if (host === 'loom.com' || host.endsWith('.loom.com')) {
        const segments = parsed.pathname.split('/').filter(Boolean);
        const videoId =
          segments[0] === 'share' || segments[0] === 'embed'
            ? (segments[1] ?? '')
            : (segments.pop() ?? '');
        return /^[\w-]+$/.test(videoId) ? `https://www.loom.com/embed/${videoId}` : '';
      }
    } catch {
      /* not a URL */
    }
    return '';
  };
  const videoUrl = (block.props?.url as string) || '';
  const providerSrc = getEmbedUrl(videoUrl);

  // Older editors stored `#` when the empty field lost focus.
  if (!block.props?.url || block.props.url === '#') {
    return (
      <div className="flex gap-3 my-3 p-4 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 shadow-sm">
        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 shadow-sm">
          <VideoIcon className="w-5 h-5 text-slate-400" />
        </div>
        <div className="flex-1">
          <input
            aria-label="Video URL"
            className="w-full bg-transparent border-none text-sm focus:ring-0 placeholder:text-slate-400 dark:placeholder:text-slate-600 font-semibold text-slate-700 dark:text-slate-300"
            placeholder="Paste video URL..."
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveUrl();
              }
            }}
            onBlur={saveUrl}
          />
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            YouTube, Vimeo, Loom
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="my-3 relative group/video" contentEditable={false}>
      <div className="aspect-video w-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-black rounded-lg overflow-hidden border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
        <iframe
          src={providerSrc || untrustedFrameSrc(videoUrl) || undefined}
          sandbox={providerSrc ? undefined : UNTRUSTED_FRAME_SANDBOX}
          title="Embedded video"
          className="w-full h-full"
          allowFullScreen
          allow="autoplay; fullscreen; picture-in-picture"
        />
      </div>
      <div className="absolute top-2 end-2 opacity-0 group-hover/video:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-all">
        <button
          tabIndex={0}
          type="button"
          aria-label="Remove video"
          onClick={() => {
            setInputUrl('');
            onUpdate({ props: { ...block.props, url: undefined } });
          }}
          className="p-1.5 bg-white/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-300 rounded-lg shadow-lg hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 backdrop-blur-md transition-all"
        >
          <Trash2Icon className="w-3.5 h-3.5" />
        </button>
      </div>
      <input
        className="w-full mt-2 text-xs text-center text-slate-500 dark:text-slate-400 bg-transparent border-none focus:ring-0 placeholder:text-slate-300 dark:placeholder:text-slate-600 italic"
        aria-label="Video caption"
        placeholder="Caption..."
        value={captionText(block.content)}
        onChange={(e) => onUpdate({ content: captionHtml(e.target.value) })}
      />
    </div>
  );
};

/**
 * Audio Block with upload support
 */
export const AudioBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input for retry capability
    e.target.value = '';

    try {
      const file_url = await readFileAsDataUrl(file);
      onUpdate({
        props: {
          ...block.props,
          url: file_url,
          name: file.name,
          type: file.type,
        },
      });
    } catch (error) {
      console.error('MediaBlocks.handleAudioUpload', error);
    }
  };

  const rawAudioUrl = typeof block.props?.url === 'string' ? block.props.url.trim() : '';
  const audioSrc = /^data:audio\/[a-z0-9.+-]+;base64,/i.test(rawAudioUrl)
    ? rawAudioUrl
    : safeSrc(rawAudioUrl);

  if (!audioSrc) {
    return (
      <div className="flex gap-3 my-3 p-4 bg-gradient-to-br from-violet-50 to-purple-50 dark:from-violet-900/20 dark:to-purple-900/20 rounded-xl border-2 border-dashed border-violet-300 dark:border-violet-800 hover:border-violet-400 dark:hover:border-violet-600 transition-all cursor-pointer relative group shadow-sm">
        <div className="p-2.5 rounded-xl bg-violet-100 dark:bg-violet-900/30 shadow-sm">
          <MusicIcon className="w-5 h-5 text-violet-500" />
        </div>
        <div className="flex-1">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Upload Audio
          </span>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            MP3, WAV, OGG · up to 1 MB
          </p>
        </div>
        <input
          type="file"
          accept="audio/*"
          aria-label="Upload audio"
          className="absolute inset-0 opacity-0 cursor-pointer"
          onChange={(event) => {
            void handleAudioUpload(event);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="my-3 p-3 bg-gradient-to-r from-violet-50/80 to-purple-50/80 dark:from-violet-900/20 dark:to-purple-900/20 rounded-xl border border-violet-200/50 dark:border-violet-800/50 relative group/audio shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white shadow-md">
          <MusicIcon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
            {(block.props?.name as string | undefined) || 'Audio'}
          </div>
          <audio controls className="w-full h-7 mt-1.5" src={audioSrc} />
        </div>
        <button
          tabIndex={0}
          type="button"
          aria-label="Remove audio"
          onClick={() => onUpdate({ props: {} })}
          className="p-1.5 opacity-0 group-hover/audio:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg"
        >
          <Trash2Icon className="w-3.5 h-3.5 text-red-500" />
        </button>
      </div>
    </div>
  );
};

/** Only explicitly non-active MIME types are offered as downloadable `data:` URLs. */
const SAFE_DATA_URL =
  /^data:\s*(?:application\/pdf|text\/plain|text\/csv|application\/json|image\/(?:png|jpeg|gif|webp|avif))(?:\s*;\s*[a-z0-9.+-]+=(?:[a-z0-9._+-]+|"[^"\r\n]*"))*(?:\s*;\s*base64)?,/i;

/** Active document/script extensions neutralized on download filenames. */
const ACTIVE_DOWNLOAD_EXT = /\.(?:x?html?|svg|xml|xsl|m?js)$/i;

/** Strips path separators/control chars and neutralizes active extensions for `download`. */
export function sanitizeDownloadFilename(raw: unknown): string | true {
  if (typeof raw !== 'string') return true;
  const cleaned = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\]+/g, '_')
    .trim()
    .replace(/^\.+/, '');
  if (!cleaned) return true;
  return ACTIVE_DOWNLOAD_EXT.test(cleaned) ? `${cleaned}.txt` : cleaned;
}

/**
 * Enhanced File Block with icons and download
 */
export const FileBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input for retry capability
    e.target.value = '';

    try {
      const file_url = await readFileAsDataUrl(file);
      onUpdate({
        props: {
          ...block.props,
          url: file_url,
          name: file.name,
          size: file.size,
          type: file.type,
        },
      });
    } catch (error) {
      console.error('MediaBlocks.handleFileUpload', error);
    }
  };

  const getFileIcon = (type: string | undefined): React.ElementType => {
    if (type?.includes('pdf')) return FileTextIcon;
    if (type?.includes('image')) return ImageIcon;
    if (type?.includes('video')) return VideoIcon;
    if (type?.includes('audio')) return MusicIcon;
    if (type?.includes('zip') || type?.includes('rar')) return BoxIcon;
    return FileJsonIcon;
  };

  const FileIcon = getFileIcon(block.props?.type as string | undefined);
  // Uploads are stored as data: URLs; anything else must be a plain web link.
  // A peer's page, SVG or script stored as a `data:` file is not offered.
  const rawFileUrl = String(block.props?.url ?? '').trim();
  const fileHref = /^data:/i.test(rawFileUrl)
    ? SAFE_DATA_URL.test(rawFileUrl)
      ? rawFileUrl
      : undefined
    : safeHref(rawFileUrl);
  const downloadName = sanitizeDownloadFilename(block.props?.name);

  if (!block.props?.url) {
    return (
      <div className="flex gap-3 my-3 p-4 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition-all cursor-pointer relative group shadow-sm">
        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 transition-all group-hover:scale-105 shadow-sm">
          <PaperclipIcon className="w-5 h-5 text-slate-400 group-hover:text-blue-500 transition-colors" />
        </div>
        <div className="flex-1">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Upload File
          </span>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            Any file type · up to 1 MB
          </p>
        </div>
        <input
          type="file"
          aria-label="Upload file"
          className="absolute inset-0 opacity-0 cursor-pointer"
          onChange={(event) => {
            void handleFileUpload(event);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="my-3 flex items-center gap-3 p-3 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md group/file relative hover:border-blue-300 dark:hover:border-blue-600 hover:shadow-lg transition-all"
      contentEditable={false}
    >
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white shadow-md">
        {React.createElement(FileIcon, { className: 'w-5 h-5' } as any)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate text-slate-700 dark:text-slate-200">
          {(block.props?.name as string) || 'Unknown File'}
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          {block.props?.size
            ? `${Math.max(0.1, (block.props?.size as number) / 1024).toFixed(1)} KB`
            : 'Unknown size'}
        </div>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover/file:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-all">
        {fileHref && fileHref !== '#' ? (
          <a
            href={fileHref}
            download={downloadName}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-md text-blue-600 dark:text-blue-400 transition-all"
            title="Download"
          >
            <DownloadIcon className="w-4 h-4" />
          </a>
        ) : null}
        <button
          tabIndex={0}
          onClick={() => onUpdate({ props: {} })}
          className="p-1.5 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-md text-red-500 transition-all"
          title="Remove"
        >
          <Trash2Icon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
