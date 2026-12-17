import { CollabCapsuleButton } from '@/components/shared/CollabCapsuleButton';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { selectUnreadChatCount, useCollabBridgeStore } from '@/store/collab';

/**
 * Compact inline collaboration capsule mounted directly inside canvas/board/studio toolbars.
 */
export function CollabInlineCapsule({
  compact = false,
  className,
  variant = 'toolbar',
}: {
  compact?: boolean;
  className?: string;
  variant?: 'header' | 'toolbar';
}) {
  const summary = useCollabBridgeStore((s) => s.summary);
  const unreadChat = useCollabBridgeStore(selectUnreadChatCount);
  const currentSurface = useCollabBridgeStore((s) => s.surface);
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const toggleFollowPeer = useCollabBridgeStore((s) => s.toggleFollowPeer);

  const currentUrl =
    currentSurface?.url ??
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/');

  return (
    <CollabCapsuleButton
      summary={summary}
      unreadChat={unreadChat}
      currentUrl={currentUrl}
      compact={compact}
      variant={variant}
      {...(className ? { className } : {})}
      onOpenHub={openHub}
      onToggleFollow={toggleFollowPeer}
      onNavigate={navigateToAppUrl}
    />
  );
}
