import { useState, type SyntheticEvent } from 'react';
import { ImageOffIcon, RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';

export function AdminArtwork({
  src,
  alt,
  className,
  fallbackClassName,
  fallbackLabel = `${alt} unavailable`,
  onLoad,
  onError,
  onRetry,
  srcSet,
  sizes,
}: {
  src: string;
  alt: string;
  srcSet?: string;
  sizes?: string;
  className?: string;
  fallbackClassName?: string;
  fallbackLabel?: string;
  onLoad?: (event: SyntheticEvent<HTMLImageElement>) => void;
  onError?: () => void;
  onRetry?: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  if (!failed) {
    return (
      <img
        src={src}
        {...(srcSet ? { srcSet, sizes } : {})}
        alt={alt}
        className={className}
        // No `loading="lazy"`: inside the console's nested overflow panels it
        // painted a broken icon. Async decode keeps the main thread free instead.
        decoding="async"
        onLoad={onLoad}
        onError={() => {
          setFailedSrc(src);
          onError?.();
        }}
      />
    );
  }

  return (
    <div
      className={cn('grid place-items-center gap-1 text-center text-ink3', fallbackClassName)}
      role="img"
      aria-label={fallbackLabel}
    >
      <ImageOffIcon className="h-6 w-6" aria-hidden />
      {src ? (
        <button
          tabIndex={0}
          type="button"
          className="flex items-center gap-1 rounded-md border border-edge bg-panel px-2 py-1 text-[10px] font-semibold text-ink2 hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent"
          aria-label={`Retry ${alt}`}
          onClick={(event) => {
            event.stopPropagation();
            setFailedSrc(null);
            onRetry?.();
          }}
        >
          <RefreshCwIcon className="h-3 w-3" aria-hidden /> Retry image
        </button>
      ) : null}
    </div>
  );
}
