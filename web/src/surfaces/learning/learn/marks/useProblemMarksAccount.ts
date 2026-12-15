import { useAuthOptional } from '@/platform/session/authContext';
import { readSignedInHint } from '@/store/auth/signedInHint';

export { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';

/**
 * True while a signed-in session is still hydrating: bookmarks are the guest
 * store until then, so a toggle would land there and be dropped at sign-in.
 */
export function useBookmarkAccountPending(): boolean {
  const auth = useAuthOptional();
  return auth?.configured === false && (auth.loading || readSignedInHint());
}

/** Bookmark and tag are free. Other personalization still uses the account hook. */
export function problemSaveLabel(saved: boolean): string {
  return saved ? 'Remove from saved problems' : 'Save problem for later';
}

export function problemTagLabel(count: number): string {
  return count > 0 ? `Tags (${count})` : 'Tag this problem';
}

export function librarySaveLabel(title: string, saved: boolean): string {
  return saved ? `Unsave ${title}` : `Save ${title}`;
}
