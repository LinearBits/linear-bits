/** Pieces shared by the app card and its peek sheet. */
import { useState } from 'react';
import { LogInIcon, ShieldCheckIcon, SparklesIcon } from 'lucide-react';
import { lockedLine, type AppEntityAccess } from './appEntities/appEntityAccess';
import type { AppEntityAdapter } from './appEntities/appEntityTypes';

export function AppThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return (
    <img
      className="idea-app__thumb"
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(src)}
    />
  );
}

export function AppLockedLine({
  access,
  adapter,
}: {
  access: AppEntityAccess;
  adapter: AppEntityAdapter;
}) {
  if (!access.reason) return null;
  const Icon =
    access.reason === 'sign-in'
      ? LogInIcon
      : access.reason === 'admin'
        ? ShieldCheckIcon
        : SparklesIcon;
  return (
    <p className="idea-app__locked" data-lock={access.reason}>
      <Icon size={11} aria-hidden />
      <span>{lockedLine(access.reason, adapter.label, access.pending)}</span>
    </p>
  );
}
