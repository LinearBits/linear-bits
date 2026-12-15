/**
 * Whether the viewer may read an app entity on a board card. Catalog-backed
 * entities (lessons, quizzes) take the same verdict as the Library, so a card
 * never shows a body the Library would wall; the card then shows only the
 * published label (title, type, minutes) and a lock. Until the viewer's plan
 * is known the card stays shut but says so (`pending`), rather than telling a
 * subscriber their own content is part of Pro.
 */
import type { CatalogLockReason } from '@/content/catalogLock';
import { useAuthOptional } from '@/platform/session/authContext';
import { canOpenYouTubeStudio } from '@/lib/adminAccess';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  PREMIUM_CONTENT,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import type { AppEntityGate } from './appEntityTypes';

export interface AppEntityAccess {
  /** May the viewer see the entity's body (blurb, preview art). */
  read: boolean;
  /** Why it is withheld; null when open. */
  reason: CatalogLockReason | 'admin' | null;
  /** Withheld only while the viewer's sign-in and plan are still loading. */
  pending?: boolean | undefined;
}

const OPEN: AppEntityAccess = { read: true, reason: null };
const PENDING: AppEntityAccess = { read: false, reason: 'plan', pending: true };

/** Signed in with a real account (guests and anonymous sessions are not). */
function useSignedIn(): boolean {
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  return (
    !!auth?.configured &&
    !!profile &&
    !profile.is_anonymous &&
    !auth.isAnonymous &&
    !auth.loading &&
    !auth.authUnavailable
  );
}

export function useAppEntityAccess(gate: AppEntityGate | null): AppEntityAccess {
  const verdictFor = useCatalogItemVerdict();
  const auth = useAuthOptional();
  const signedIn = useSignedIn();
  const { allowed: premium, resolved } = usePremiumFeature(PREMIUM_CONTENT);
  if (!gate || gate.type === 'open') return OPEN;
  if (gate.type === 'admin') {
    if (auth?.loading) return { read: false, reason: 'admin', pending: true };
    return auth &&
      !auth.authUnavailable &&
      !auth.isAnonymous &&
      !auth.impersonating &&
      canOpenYouTubeStudio(auth.profile)
      ? OPEN
      : { read: false, reason: 'admin' };
  }
  if (gate.type === 'fixed') {
    if (gate.reason === 'sign-in') {
      if (signedIn) return OPEN;
      return resolved ? { read: false, reason: 'sign-in' } : PENDING;
    }
    // Unresolved entitlements read as locked: the card never flashes a Pro body.
    if (premium) return OPEN;
    return resolved ? { read: false, reason: 'plan' } : PENDING;
  }
  const verdict = verdictFor(gate.itemId);
  if (!verdict.locked && verdict.reason === undefined) return OPEN;
  if (!resolved && !verdict.read) return PENDING;
  return { read: verdict.read, reason: verdict.reason ?? 'plan' };
}

/** The line a locked card shows in place of its body (`pending`: access is still being checked). */
export function lockedLine(
  reason: CatalogLockReason | 'admin',
  label: string,
  pending = false,
): string {
  if (pending) return `Checking access to this ${label.toLowerCase()}…`;
  if (reason === 'admin') return `This ${label.toLowerCase()} is in admin preview.`;
  return reason === 'sign-in'
    ? `Sign in free to open this ${label.toLowerCase()}.`
    : `This ${label.toLowerCase()} is part of Pro.`;
}
