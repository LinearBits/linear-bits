/**
 * Round portrait that falls back to initials when there is no image or it fails.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/ProfileImage.tsx` (Apache-2.0).
 */
import { useState } from 'react';
import { cn } from './cn';

export interface ProfileImageProps {
  readonly name: string;
  readonly src?: string | null | undefined;
  /** Fill behind the initials, such as a person's presence color. */
  readonly color?: string | undefined;
  /** Set when the name is not already written beside the portrait. */
  readonly labelled?: boolean | undefined;
  readonly className?: string | undefined;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = [...(parts[0] ?? '?')];
  const last = parts.length > 1 ? [...parts[parts.length - 1]!] : null;
  return (last ? first[0]! + last[0]! : first.slice(0, 2).join('')).toUpperCase();
}

export function ProfileImage({ name, src, color, labelled = false, className }: ProfileImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const frame = cn('size-7 shrink-0 rounded-full', className);
  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt={labelled ? name : ''}
        onError={() => setFailedSrc(src)}
        className={cn(frame, 'aspect-square object-cover')}
      />
    );
  }
  return (
    <span
      {...(labelled ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
      style={color ? { backgroundColor: color } : undefined}
      className={cn(
        'inline-flex items-center justify-center text-[0.65rem] font-bold leading-none',
        color ? 'text-primary-solid-foreground' : 'bg-surface-300 text-ink2',
        frame,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
