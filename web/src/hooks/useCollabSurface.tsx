import { useEffect, useRef } from 'react';
import { CollabCapsuleButton } from '@/components/shared/CollabCapsuleButton';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import {
  selectUnreadChatCount,
  useCollabBridgeStore,
  type CollabSurfaceDescriptor,
} from '@/store/collab';

/**
 * Registers the active page surface into the collaboration bridge so peers see
 * your current LinearBits location ("on Two Sum", "on Sliding Window article")
 * and Hub contextual actions ("Open on Board") stay relevant.
 */
export function useCollabSurfaceRegistration(descriptor: CollabSurfaceDescriptor | null): void {
  const registeredRef = useRef<CollabSurfaceDescriptor | null>(null);
  const key = descriptor
    ? `${descriptor.surface}|${descriptor.url}|${descriptor.title}|${descriptor.section ?? ''}|${descriptor.itemId ?? ''}|${descriptor.addToBoardLabel ?? ''}`
    : '';
  const latestRef = useRef(descriptor);
  latestRef.current = descriptor;

  useEffect(() => {
    const next = latestRef.current;
    registeredRef.current = next;
    useCollabBridgeStore.getState().setSurface(next);
    return () => {
      if (
        registeredRef.current &&
        useCollabBridgeStore.getState().surface === registeredRef.current
      ) {
        useCollabBridgeStore.getState().setSurface(null);
      }
    };
  }, [key]);
}

/**
 * Inline Collaboration Capsule usable inside any surface (Problem Studio,
 * Articles, 3D Rooms, Scratch, Study/Interview Hub) via `hooks/` with zero
 * cross-slice dependencies.
 */
export function CollabSurfaceCapsule({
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
