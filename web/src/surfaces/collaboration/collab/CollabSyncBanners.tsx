import type { SessionKind } from '@/lib/session/types';
import { SoloFallbackBanner } from './SoloFallbackBanner';
import { endedBannerMessage } from './endedBannerCopy';

export function CollabSyncBanners({
  backendDegraded,
  bannerDismissed,
  sessionKind,
  dismissBackendBanner,
  persistenceError,
  persistenceBannerDismissed,
  dismissPersistenceBanner,
  syncOffline,
  syncBannerDismissed,
  dismissSyncBanner,
  ended,
  kicked,
  admissionPending,
  lockPending,
  roomNoun,
  isHost,
  retryYjs,
}: {
  backendDegraded: boolean;
  bannerDismissed: boolean;
  sessionKind: SessionKind;
  dismissBackendBanner: () => void;
  persistenceError: string | null | undefined;
  persistenceBannerDismissed: boolean;
  dismissPersistenceBanner: () => void;
  syncOffline: boolean;
  syncBannerDismissed: boolean;
  dismissSyncBanner: () => void;
  ended: boolean;
  kicked: boolean;
  admissionPending: boolean;
  lockPending: boolean;
  roomNoun: string;
  isHost: boolean;
  retryYjs: () => void;
}) {
  // Terminal room states (ended/kicked) always take precedence over degraded/offline notices.
  if (syncOffline && !syncBannerDismissed && (ended || kicked)) {
    return (
      <SoloFallbackBanner
        title={
          ended
            ? `${roomNoun[0]!.toUpperCase()}${roomNoun.slice(1)} ended`
            : `Removed from the ${roomNoun}`
        }
        message={
          ended
            ? endedBannerMessage(roomNoun, isHost)
            : `The host removed you from this ${roomNoun}. Your edits are no longer shared; ask the host for a new invite to rejoin.`
        }
        onDismiss={dismissSyncBanner}
      />
    );
  }
  if (persistenceError && !persistenceBannerDismissed) {
    return (
      <SoloFallbackBanner
        title="Cloud persistence interrupted"
        message={persistenceError}
        onDismiss={dismissPersistenceBanner}
      />
    );
  }
  if (backendDegraded && !bannerDismissed && sessionKind === 'interview') {
    return (
      <SoloFallbackBanner
        title="Running without cloud persistence"
        message="Durable guest invite links and session history are unavailable. The live relay still works, so the room stays shared."
        onDismiss={dismissBackendBanner}
      />
    );
  }
  if (!syncOffline || syncBannerDismissed) return null;
  const title = admissionPending
    ? 'Waiting for the host'
    : lockPending
      ? 'Board locked'
      : undefined;
  const message = admissionPending
    ? 'The host has not admitted you yet. Anything you type or draw is kept on this device and sent to the room once they let you in; you join automatically.'
    : lockPending
      ? 'The host has locked the board, so live updates are paused. They resume automatically when the host unlocks it.'
      : 'Live document sync is offline. Edits you make now are kept in this tab and merged into the room when the connection returns.';
  return (
    <SoloFallbackBanner
      title={title}
      message={message}
      onDismiss={dismissSyncBanner}
      onRetry={admissionPending ? undefined : retryYjs}
    />
  );
}
