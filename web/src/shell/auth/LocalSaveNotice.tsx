import { useCallback, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { Notice } from '@linearbits/design/components';
import { AuthButton } from './AuthButton';
import {
  dismissGuestSaveNotice,
  formatPendingSummary,
  getPendingGuestCounts,
  isGuestSaveNoticeDismissed,
} from '@/store/guestPersistence';

export function LocalSaveNotice({
  feature,
  className,
  dismissible = true,
  floating = false,
  floatingClassName,
  mobileCompact = false,
}: {
  feature?: string;
  className?: string;
  dismissible?: boolean;
  /** Dock the notice to the bottom-right of the viewport as a closeable toast. */
  floating?: boolean;
  /**
   * Replaces the default `bottom-4` anchor. The collaboration board passes a
   * calc that clears the mode dock and the pin tray.
   */
  floatingClassName?: string;
  mobileCompact?: boolean;
}) {
  // The stored dismissal is keyed by how much guest data was pending when it was
  // made, so it has to be re-read: latching it in state at mount kept the notice
  // hidden for the rest of the session no matter how much unsaved work piled up.
  const [, bumpDismissal] = useState(0);
  const dismissed = isGuestSaveNoticeDismissed();
  const counts = getPendingGuestCounts();
  const pending = formatPendingSummary(counts);
  const featureLine = feature ? `Your work in ${feature} is saved on this device only.` : null;

  const handleDismiss = useCallback(() => {
    dismissGuestSaveNotice();
    bumpDismissal((n) => n + 1);
  }, []);

  if (dismissed) return null;

  return (
    <div
      className={
        floating
          ? `local-save-notice pointer-events-none fixed right-4 z-40 w-[min(24rem,calc(100vw-2rem))] ${floatingClassName ?? 'bottom-4'} ${className ?? ''}`
          : `local-save-notice px-4 py-3 sm:px-6 ${className ?? ''}`
      }
    >
      <Notice
        badge="This device"
        badgeTone="warning"
        title="Get Pro to keep this permanently"
        description={
          <>
            {featureLine && <>{featureLine} </>}
            {pending ? (
              <>
                You have {pending} here. Sign in and get Pro to sync across devices and keep it
                permanently.
              </>
            ) : (
              <>Sign in and get Pro to sync across devices and keep your data permanently.</>
            )}
          </>
        }
        compact={floating}
        className={
          floating
            ? `pointer-events-auto shadow-2xl ${mobileCompact ? 'hidden sm:block' : ''}`
            : 'max-w-md'
        }
        media={
          <div className="rounded-lg bg-warnbg p-2 text-warn">
            <CloudOff className="h-4 w-4" aria-hidden />
          </div>
        }
        actions={<AuthButton variant="header" signInLabel="Sign in free" signInTab="signup" />}
        {...(dismissible ? { onDismiss: handleDismiss } : {})}
      />
      {floating && mobileCompact ? (
        <Notice
          title="Get Pro to keep this board"
          compact
          className="pointer-events-auto shadow-2xl sm:hidden"
          actions={<AuthButton variant="header" signInLabel="Sign in free" signInTab="signup" />}
          {...(dismissible ? { onDismiss: handleDismiss } : {})}
        />
      ) : null}
    </div>
  );
}
