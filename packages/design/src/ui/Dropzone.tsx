import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react';
import { CheckCircle2Icon, FileIcon, UploadIcon, XIcon } from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { Btn } from './formControls';
import { focusRing } from './typography';

export interface DropzoneFileItem {
  readonly id: string;
  readonly file: File;
  readonly errors: readonly string[];
  readonly status?: 'idle' | 'uploading' | 'uploaded' | 'error' | undefined;
  readonly errorMessage?: string | undefined;
}

export function formatDropzoneBytes(bytes: number, decimals = 2): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 bytes';
  const k = 1000;
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'] as const;
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const scaled = bytes / k ** idx;
  return `${Number.parseFloat(scaled.toFixed(Math.max(0, decimals)))} ${units[idx]}`;
}

export function validateDropzoneFile(
  file: File,
  {
    maxFileSize = Number.POSITIVE_INFINITY,
    accept,
  }: { maxFileSize?: number | undefined; accept?: readonly string[] | undefined },
): string[] {
  const errors: string[] = [];
  if (file.size > maxFileSize) {
    errors.push(
      `File exceeds ${formatDropzoneBytes(maxFileSize)} (${formatDropzoneBytes(file.size)})`,
    );
  }
  if (accept && accept.length > 0) {
    const allowed = accept.some((pattern) => {
      const p = pattern.trim().toLowerCase();
      if (!p) return false;
      if (p.startsWith('.')) return file.name.toLowerCase().endsWith(p);
      if (p.endsWith('/*')) return file.type.toLowerCase().startsWith(p.slice(0, -1));
      return file.type.toLowerCase() === p;
    });
    if (!allowed) errors.push(`Unsupported file type (${file.type || file.name})`);
  }
  return errors;
}

export interface DropzoneProps {
  readonly files: readonly DropzoneFileItem[];
  readonly onFilesChange: (files: DropzoneFileItem[]) => void;
  readonly onUpload?: (() => void | Promise<void>) | undefined;
  readonly maxFiles?: number | undefined;
  readonly maxFileSize?: number | undefined;
  readonly accept?: readonly string[] | undefined;
  readonly loading?: boolean | undefined;
  readonly isSuccess?: boolean | undefined;
  readonly uploadLabel?: string | undefined;
  readonly emptyTitle?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly footer?: ReactNode | undefined;
}

/**
 * Dropzone — dependency-free drag-and-drop file uploader with MIME/extension
 * and byte-size validation, removable queue rows, upload trigger, and status
 * announcements.
 *
 * Adapted from Supabase UI Library
 * `apps/ui-library/registry/default/blocks/dropzone/components/dropzone.tsx`
 * (Apache-2.0).
 */
export function Dropzone({
  files,
  onFilesChange,
  onUpload,
  maxFiles = 5,
  maxFileSize = 10_000_000,
  accept,
  loading = false,
  isSuccess = false,
  uploadLabel = 'Upload files',
  emptyTitle,
  disabled = false,
  className,
  footer,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const idSeqRef = useRef(0);

  const appendFiles = useCallback(
    (incoming: FileList | null) => {
      if (!incoming || incoming.length === 0 || disabled) return;
      const additions: DropzoneFileItem[] = [];
      for (let i = 0; i < incoming.length; i += 1) {
        const file = incoming[i]!;
        idSeqRef.current += 1;
        additions.push({
          // A per-instance sequence keeps ids unique when the same file is added twice.
          id: `${file.name}-${file.size}-${file.lastModified}-${idSeqRef.current}`,
          file,
          errors: validateDropzoneFile(file, { maxFileSize, accept }),
          status: 'idle',
        });
      }
      onFilesChange([...files, ...additions]);
    },
    [files, onFilesChange, maxFileSize, accept, disabled],
  );

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    appendFiles(event.dataTransfer.files);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    appendFiles(event.target.files);
    event.target.value = '';
  };

  const exceedMax = files.length > maxFiles;
  const hasErrors = files.some((item) => item.errors.length > 0 || item.status === 'error');

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragActive(true);
      }}
      onDragLeave={(e) => {
        // dragleave also fires when the pointer moves onto a child; only reset on a real exit.
        const next = e.relatedTarget;
        if (next instanceof Node && e.currentTarget.contains(next)) return;
        setDragActive(false);
      }}
      onDrop={handleDrop}
      className={cn(
        'rounded-[var(--radius)] border-2 p-5 text-center transition-colors',
        isSuccess
          ? 'border-solid border-good bg-goodbg/30'
          : hasErrors
            ? 'border-dashed border-bad bg-badbg/20'
            : dragActive
              ? 'border-dashed border-accent bg-accentbg/30'
              : 'border-dashed border-border-control bg-surface-75',
        disabled && 'opacity-60',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        multiple={maxFiles > 1}
        accept={accept?.join(',')}
        disabled={disabled}
        onChange={handleInputChange}
        className="hidden"
        aria-label="Choose files to upload"
      />

      {isSuccess ? (
        <div role="status" className="flex items-center justify-center gap-2 text-good">
          <CheckCircle2Icon aria-hidden="true" className="size-4 shrink-0" />
          <p className={cn(chromeText.sm, 'font-medium')}>
            Uploaded {files.length} {files.length === 1 ? 'file' : 'files'}
          </p>
        </div>
      ) : files.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5">
          <UploadIcon aria-hidden="true" className="size-5 text-ink3" />
          <p className={cn(chromeText.sm, 'font-medium text-ink')}>
            {emptyTitle ?? `Upload up to ${maxFiles} ${maxFiles === 1 ? 'file' : 'files'}`}
          </p>
          <p className={cn(chromeText.xs, 'text-ink3')}>
            Drag and drop or{' '}
            <button
              tabIndex={0}
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className={cn(focusRing, 'rounded underline hover:text-ink')}
            >
              browse files
            </button>
          </p>
          {Number.isFinite(maxFileSize) && (
            <p className={cn(chromeText.tight, 'text-ink3')}>
              Max size: {formatDropzoneBytes(maxFileSize)}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col text-start">
          <ul className="divide-y divide-border-default">
            {files.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-border-default bg-surface-100 text-ink3">
                  <FileIcon aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn(chromeText.xs, 'truncate font-medium text-ink')}>
                    {item.file.name}
                  </p>
                  {item.errors.length > 0 ? (
                    <p className={cn(chromeText.tight, 'text-bad')}>{item.errors.join(', ')}</p>
                  ) : item.status === 'error' ? (
                    <p className={cn(chromeText.tight, 'text-bad')}>
                      {item.errorMessage ?? 'Upload failed'}
                    </p>
                  ) : item.status === 'uploading' || loading ? (
                    <p className={cn(chromeText.tight, 'text-ink3')}>Uploading…</p>
                  ) : item.status === 'uploaded' ? (
                    <p className={cn(chromeText.tight, 'text-good')}>Uploaded</p>
                  ) : (
                    <p className={cn(chromeText.tight, 'text-ink3 tabular-nums')}>
                      {formatDropzoneBytes(item.file.size)}
                    </p>
                  )}
                </div>
                {!loading && item.status !== 'uploaded' && (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => onFilesChange(files.filter((f) => f.id !== item.id))}
                    className={cn(
                      focusRing,
                      'inline-flex size-6 shrink-0 items-center justify-center rounded text-ink3 hover:bg-surface-200 hover:text-ink',
                    )}
                  >
                    <XIcon aria-hidden="true" className="size-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {exceedMax && (
            <p role="alert" className={cn(chromeText.xs, 'mt-2 text-bad')}>
              Maximum {maxFiles} {maxFiles === 1 ? 'file' : 'files'} allowed. Remove{' '}
              {files.length - maxFiles}.
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Btn
              type="button"
              size="xs"
              variant="quiet"
              disabled={disabled || loading}
              onClick={() => inputRef.current?.click()}
            >
              Add more
            </Btn>
            {onUpload && (
              <Btn
                type="button"
                size="xs"
                variant="primary"
                disabled={disabled || exceedMax || hasErrors}
                loading={loading}
                onClick={() => void onUpload()}
              >
                {loading ? 'Uploading…' : uploadLabel}
              </Btn>
            )}
          </div>
        </div>
      )}

      {footer && <div className="mt-3">{footer}</div>}
    </div>
  );
}
