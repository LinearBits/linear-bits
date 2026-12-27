/**
 * Embed Block Components
 * External content embeds: Mermaid, Bookmark, Embed, Social, Map, PDF
 */

import React, { useEffect, useState } from 'react';
import { sanitizeDownloadFilename } from './MediaBlocks';
import {
  GitBranchIcon,
  BookmarkIcon,
  ExternalLinkIcon,
  CodeIcon,
  MapPinIcon,
  FileTextIcon,
  Loader2Icon,
  VideoIcon,
  MessageSquareIcon,
  CameraIcon,
  BriefcaseIcon,
  UsersIcon,
} from 'lucide-react';
import { safeHref, safeSrc } from '../internal/safeUrl';
import { pushAppToast } from '../toast';
import { readFileAsDataUrl, toWebUrlOrWarn } from '../local';
import type { BlockComponentProps } from '../types';
import { UNTRUSTED_FRAME_SANDBOX, revokeEmbedBlob, untrustedFrameSrc } from './embedFrame';

export { revokeEmbedBlob };

/**
 * Normalises a pasted link to an absolute http(s) URL, or null. Notes are
 * shared on collaborative boards, so a stored `javascript:` link or iframe
 * source would run in every viewer's session.
 */
function toWebUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Mermaid Diagram Block
 */
export const MermaidBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [isEditing, setIsEditing] = useState(!block.content);

  const defaultDiagram = `graph TD
    A[Start] --> B{Is it?}
    B -->|Yes| C[OK]
    B -->|No| D[End]`;

  const [code, setCode] = useState(() => block.content || defaultDiagram);
  // Every keystroke is saved with the block, so closing the note mid-edit keeps
  // it; a teammate's change to the saved diagram shows in the textarea.
  const [savedContent, setSavedContent] = useState(block.content);
  if (block.content !== savedContent) {
    setSavedContent(block.content);
    if (block.content !== code) setCode(block.content ?? '');
  }

  if (isEditing) {
    return (
      <div
        className="my-3 rounded-xl border border-teal-200/50 dark:border-teal-800/50 overflow-hidden shadow-md"
        contentEditable={false}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-teal-50/80 to-cyan-50/80 dark:from-teal-900/20 dark:to-cyan-900/20 border-b border-teal-200/50 dark:border-teal-800/50">
          <div className="flex items-center gap-2">
            <GitBranchIcon className="w-4 h-4 text-teal-500" />
            <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
              Mermaid Diagram
            </span>
          </div>
          <button
            tabIndex={0}
            onClick={() => {
              onUpdate({ content: code });
              setIsEditing(false);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-teal-500 text-white rounded-md hover:bg-teal-600 transition-all shadow-sm"
          >
            Preview
          </button>
        </div>
        <textarea
          className="w-full p-4 bg-slate-900 text-slate-100 font-mono text-sm min-h-[180px] focus:outline-none placeholder:text-slate-500"
          aria-label="Mermaid diagram code"
          value={code ?? ''}
          onChange={(e) => {
            setCode(e.target.value);
            onUpdate({ content: e.target.value });
          }}
          placeholder="graph TD..."
        />
      </div>
    );
  }

  return (
    <div
      className="my-3 p-5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 cursor-pointer hover:border-teal-300 dark:hover:border-teal-600 hover:shadow-md transition-all group/mermaid shadow-sm"
      onClick={() => setIsEditing(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setIsEditing(true);
        }
      }}
      aria-label="Edit Mermaid diagram"
      contentEditable={false}
    >
      <div className="flex items-center justify-center min-h-[120px]">
        <div className="text-center">
          <GitBranchIcon className="w-8 h-8 text-teal-500 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Click to edit</p>
          <pre className="text-[11px] text-slate-400 dark:text-slate-500 mt-2 text-left max-w-xs mx-auto overflow-hidden font-mono">
            {code.length > 100 ? `${code.slice(0, 100)}…` : code}
          </pre>
        </div>
      </div>
    </div>
  );
};

/**
 * Bookmark/Link Preview Block
 */
export const BookmarkBlock = ({ block, onUpdate }: BlockComponentProps) => {
  // Notes link private and unlisted pages, so a bookmark never sends its URL to
  // a third-party unfurl or favicon service; it shows what the link itself says.
  const handleUrlSubmit = (raw: string) => {
    const url = toWebUrlOrWarn(raw);
    if (!url) return;
    onUpdate({
      props: {
        ...block.props,
        url,
        title: new URL(url).hostname,
        description: 'Link preview - click to visit',
      },
    });
  };

  if (!block.props?.url) {
    return (
      <div
        className="my-3 p-4 bg-gradient-to-br from-slate-50/80 to-slate-100/80 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 shadow-sm"
        contentEditable={false}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 shadow-sm">
            <BookmarkIcon className="w-5 h-5 text-slate-400" />
          </div>
          <input
            aria-label="Bookmark URL"
            className="flex-1 bg-transparent border-none text-sm focus:ring-0 placeholder:text-slate-400 dark:placeholder:text-slate-600 font-medium text-slate-700 dark:text-slate-300"
            placeholder="Paste URL..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleUrlSubmit(e.currentTarget.value);
              }
            }}
            onBlur={(e) => handleUrlSubmit(e.currentTarget.value)}
          />
        </div>
      </div>
    );
  }

  const bookmarkUrl = block.props?.url as string;
  // Older bookmarks stored a Google favicon-service URL: loading it would send
  // the link to Google on every view.
  const storedFavicon = safeSrc(block.props?.favicon);
  const bookmarkFavicon = /^https:\/\/www\.google\.com\/s2\/favicons/i.test(storedFavicon)
    ? ''
    : storedFavicon;
  const bookmarkTitle = block.props?.title as string;
  const bookmarkDescription = block.props?.description as string;
  const bookmarkImage = safeSrc(block.props?.image);

  return (
    <a
      href={safeHref(bookmarkUrl)}
      target="_blank"
      rel="noopener noreferrer"
      className="my-3 flex flex-col md:flex-row items-stretch overflow-hidden bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 hover:border-blue-300 dark:hover:border-blue-600 hover:shadow-lg hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-all group/bookmark shadow-md"
      contentEditable={false}
    >
      <div className="flex-1 min-w-0 p-4 flex flex-col justify-between">
        <div>
          <div className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-2 group-hover/bookmark:text-blue-600 dark:group-hover/bookmark:text-blue-400 transition-colors mb-1">
            {bookmarkTitle || bookmarkUrl}
          </div>
          <div className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3 mb-3">
            {bookmarkDescription}
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-500 truncate flex items-center gap-2">
          {bookmarkFavicon && (
            <img
              src={bookmarkFavicon}
              alt=""
              className="w-4 h-4 rounded-sm object-cover"
              loading="lazy"
            />
          )}
          <span className="truncate">{bookmarkUrl}</span>
        </div>
      </div>
      {bookmarkImage && (
        <div className="w-full md:w-1/3 min-h-[120px] md:min-h-[auto] bg-slate-100 dark:bg-slate-800 shrink-0">
          <img
            src={bookmarkImage}
            alt={bookmarkTitle}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        </div>
      )}
    </a>
  );
};

/**
 * Generic Embed Block (iframe)
 */
export const EmbedBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const saveUrl = (raw: string) => {
    const url = toWebUrlOrWarn(raw);
    if (url) onUpdate({ props: { ...block.props, url } });
  };
  if (!block.props?.url) {
    return (
      <div
        className="my-3 p-4 bg-gradient-to-br from-slate-50/80 to-slate-100/80 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 shadow-sm"
        contentEditable={false}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 shadow-sm">
            <CodeIcon className="w-5 h-5 text-slate-400" />
          </div>
          <input
            aria-label="Embed URL"
            className="flex-1 bg-transparent border-none text-sm focus:ring-0 placeholder:text-slate-400 dark:placeholder:text-slate-600 font-medium text-slate-700 dark:text-slate-300"
            placeholder="Paste URL..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveUrl(e.currentTarget.value);
              }
            }}
            onBlur={(e) => saveUrl(e.currentTarget.value)}
          />
        </div>
      </div>
    );
  }

  const embedUrl = untrustedFrameSrc(toWebUrl(String(block.props?.url ?? '')));

  return (
    <div
      className="my-3 rounded-lg overflow-hidden border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      {embedUrl ? (
        <iframe
          src={embedUrl}
          className="w-full border-none"
          style={{ height: (block.props?.height as number) || 400 }}
          sandbox={UNTRUSTED_FRAME_SANDBOX}
          title={`Embedded page from ${new URL(embedUrl).hostname}`}
        />
      ) : (
        <p className="p-4 text-sm text-slate-600 dark:text-slate-400">
          This link can’t be shown inside a note. Use a public page from another site.
        </p>
      )}
    </div>
  );
};

const PDF_DATA_PREFIX = 'data:application/pdf;base64,';

/**
 * Where a PDF block's bytes live. Uploads are inlined as a `data:` URL so the
 * note carries the file across reloads, devices and collaborators. Older builds
 * stored a `blob:` object URL, which dies with the visit that made it.
 */
export type PdfSource =
  | { kind: 'inline'; dataUrl: string }
  | { kind: 'expired' }
  | { kind: 'web'; url: string }
  | { kind: 'none' };

export function pdfSourceOf(raw: unknown): PdfSource {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { kind: 'none' };
  // Only a PDF payload: a collaborator's `data:text/html` must never be framed or opened.
  if (value.slice(0, PDF_DATA_PREFIX.length).toLowerCase() === PDF_DATA_PREFIX)
    return { kind: 'inline', dataUrl: value };
  if (value.startsWith('blob:')) return { kind: 'expired' };
  const url = safeSrc(value);
  return url ? { kind: 'web', url } : { kind: 'none' };
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name));
}

/** A PDF whose type the OS left blank reads as octet-stream; the stored URL always says PDF. */
function asPdfDataUrl(dataUrl: string): string {
  const marker = ';base64,';
  const at = dataUrl.indexOf(marker);
  if (at < 0) throw new Error('Unexpected PDF encoding');
  return PDF_DATA_PREFIX + dataUrl.slice(at + marker.length);
}

function pdfBlobFromDataUrl(dataUrl: string): Blob {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  if (!binary.startsWith('%PDF-')) {
    throw new Error('Invalid PDF header');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'application/pdf' });
}

function safePdfDownloadFilename(raw: unknown): string {
  const safe = sanitizeDownloadFilename(raw);
  if (typeof safe !== 'string' || !safe) return 'document.pdf';
  return /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
}

/**
 * The stored PDF as an object URL for as long as the block is on screen. Chrome
 * will not open a `data:` URL in a new tab, and the CSP frames `blob:` but not
 * `data:` (with `object-src 'none'`, an `<object>` preview is blocked too).
 */
function usePdfObjectUrl(dataUrl: string | null): string | null {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!dataUrl) return undefined;
    let url: string | null = null;
    try {
      url = URL.createObjectURL(pdfBlobFromDataUrl(dataUrl));
    } catch {
      url = null;
    }
    setObjectUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
      setObjectUrl(null);
    };
  }, [dataUrl]);
  return objectUrl;
}

const pdfLinkClass = 'text-xs font-medium text-blue-500 hover:text-blue-600 transition-colors';

/**
 * PDF Embed Block
 */
export const PDFBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [loading, setLoading] = useState(false);
  const source = pdfSourceOf(block.props?.url);
  const objectUrl = usePdfObjectUrl(source.kind === 'inline' ? source.dataUrl : null);
  const filename = (block.props?.filename as string) || 'PDF';

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so picking the same file again (after a refusal) still fires.
    e.target.value = '';
    if (!file) return;
    if (!isPdfFile(file)) {
      pushAppToast('That file is not a PDF.', 'bad');
      return;
    }

    setLoading(true);
    try {
      const url = asPdfDataUrl(await readFileAsDataUrl(file));
      revokeEmbedBlob(block.props?.url);
      onUpdate({ props: { ...block.props, url, filename: file.name } });
    } catch (error) {
      console.error('EmbedBlocks.handleUpload', error);
    } finally {
      setLoading(false);
    }
  };

  const fileInput = (label: string) => (
    <input
      type="file"
      accept=".pdf,application/pdf"
      aria-label={label}
      className="sr-only"
      onChange={(event) => {
        void handleUpload(event);
      }}
    />
  );

  if (source.kind === 'none') {
    return (
      <div
        className="my-3 p-6 bg-gradient-to-br from-red-50/80 to-orange-50/80 dark:from-red-900/10 dark:to-orange-900/10 rounded-xl border-2 border-dashed border-red-300 dark:border-red-800 text-center relative shadow-sm"
        contentEditable={false}
      >
        {loading ? (
          <Loader2Icon className="w-8 h-8 text-red-500 mx-auto animate-spin" />
        ) : (
          <>
            <FileTextIcon className="w-8 h-8 text-red-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Upload PDF</p>
            <p className="text-xs text-slate-500 dark:text-slate-500">
              Up to 1 MB · saved inside the note
            </p>
          </>
        )}
        <input
          type="file"
          accept=".pdf,application/pdf"
          aria-label="Upload PDF"
          onChange={(event) => {
            void handleUpload(event);
          }}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </div>
    );
  }

  if (source.kind === 'expired') {
    return (
      <div
        className="my-3 flex items-center gap-3 rounded-lg border border-slate-200/50 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5"
        contentEditable={false}
      >
        <FileTextIcon className="w-4 h-4 shrink-0 text-red-500" aria-hidden="true" />
        <p className="flex-1 min-w-0 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold">{filename}</span> · This PDF was kept only for that visit
          — attach it again.
        </p>
        {loading ? (
          <Loader2Icon className="w-4 h-4 text-red-500 animate-spin" />
        ) : (
          <label className={`${pdfLinkClass} cursor-pointer`}>
            Attach again
            {fileInput('Attach PDF again')}
          </label>
        )}
      </div>
    );
  }

  const openUrl = source.kind === 'inline' ? objectUrl : source.url;
  // A linked PDF only opens in its own tab: Chrome draws no PDF in a sandboxed
  // frame, and an unsandboxed one would load any page a collaborator named.
  const previewUrl = source.kind === 'inline' ? objectUrl : null;

  return (
    <div
      className="my-3 rounded-lg overflow-hidden border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200/50 dark:border-slate-700/50">
        <div className="flex min-w-0 items-center gap-2">
          <FileTextIcon className="w-4 h-4 shrink-0 text-red-500" />
          <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-300">
            {filename}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <label className={`${pdfLinkClass} cursor-pointer`}>
            Replace
            {fileInput('Replace PDF')}
          </label>
          {openUrl ? (
            <a href={openUrl} target="_blank" rel="noopener noreferrer" className={pdfLinkClass}>
              Open
            </a>
          ) : null}
          {source.kind === 'inline' && objectUrl ? (
            <a
              href={objectUrl}
              download={safePdfDownloadFilename(block.props?.filename)}
              className={pdfLinkClass}
            >
              Download
            </a>
          ) : null}
        </div>
      </div>
      {previewUrl ? (
        <iframe
          src={previewUrl}
          className="w-full border-none"
          style={{ height: 500 }}
          title="PDF Viewer"
        />
      ) : null}
    </div>
  );
};

/**
 * Social Embed Block
 */
export const SocialEmbedBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const saveUrl = (raw: string) => {
    const url = toWebUrlOrWarn(raw);
    if (url) onUpdate({ props: { ...block.props, url } });
  };
  const platforms = [
    { id: 'twitter', name: 'Twitter/X', icon: MessageSquareIcon, color: 'text-sky-500' },
    { id: 'youtube', name: 'YouTube', icon: VideoIcon, color: 'text-red-500' },
    { id: 'instagram', name: 'Instagram', icon: CameraIcon, color: 'text-pink-500' },
    { id: 'linkedin', name: 'LinkedIn', icon: BriefcaseIcon, color: 'text-blue-600' },
    { id: 'facebook', name: 'Facebook', icon: UsersIcon, color: 'text-blue-500' },
  ];

  const platform = platforms.find((p) => p.id === block.props?.platform);

  if (!block.props?.url) {
    return (
      <div
        className="my-3 p-4 bg-gradient-to-br from-slate-50/80 to-slate-100/80 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 shadow-sm"
        contentEditable={false}
      >
        <div className="flex items-center gap-2 mb-3">
          {platforms.map((p) => {
            const Icon = p.icon;
            return (
              <button
                tabIndex={0}
                key={p.id}
                type="button"
                aria-label={p.name}
                aria-pressed={block.props?.platform === p.id}
                onClick={() => onUpdate({ props: { ...block.props, platform: p.id } })}
                className={`p-2.5 rounded-lg transition-all ${
                  block.props?.platform === p.id
                    ? 'bg-blue-100 dark:bg-blue-900/30 shadow-sm'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${p.color}`} />
              </button>
            );
          })}
        </div>
        <input
          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-600 font-medium"
          aria-label="Post URL"
          placeholder="Paste URL..."
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              saveUrl(e.currentTarget.value);
            }
          }}
          onBlur={(e) => {
            // Picking a platform is still filling in the block.
            if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
              saveUrl(e.currentTarget.value);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="my-3 p-4 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ExternalLinkIcon className="w-3 h-3 shrink-0" />
        <a
          href={safeHref(block.props?.url)}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-blue-500 truncate font-medium"
        >
          {block.props?.url as string}
        </a>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {platform ? `Opens on ${platform.name}` : 'Opens the post in a new tab'}
      </p>
    </div>
  );
};

/**
 * Map Block
 */
export const MapBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const saveAddress = (raw: string) => {
    const address = raw.trim();
    if (address) onUpdate({ props: { ...block.props, address } });
  };
  if (!block.props?.address) {
    return (
      <div
        className="my-3 p-4 bg-gradient-to-br from-green-50/80 to-emerald-50/80 dark:from-green-900/10 dark:to-emerald-900/10 rounded-xl border-2 border-dashed border-green-300 dark:border-green-800 shadow-sm"
        contentEditable={false}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30 shadow-sm">
            <MapPinIcon className="w-5 h-5 text-green-500" />
          </div>
          <input
            className="flex-1 bg-transparent border-none text-sm focus:ring-0 placeholder:text-slate-400 dark:placeholder:text-slate-600 font-medium text-slate-700 dark:text-slate-300"
            aria-label="Map address"
            placeholder="Enter address..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveAddress(e.currentTarget.value);
              }
            }}
            onBlur={(e) => saveAddress(e.currentTarget.value)}
          />
        </div>
      </div>
    );
  }

  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(block.props?.address as string)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;

  return (
    <div
      className="my-3 rounded-lg overflow-hidden border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200/50 dark:border-slate-700/50">
        <MapPinIcon className="w-4 h-4 text-green-500 shrink-0" />
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
          {block.props?.address as string}
        </span>
      </div>
      <iframe
        src={mapUrl}
        className="w-full border-none"
        style={{ height: 320 }}
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups"
        referrerPolicy="no-referrer"
        allowFullScreen
        title={`Map of ${block.props?.address as string}`}
      />
    </div>
  );
};
