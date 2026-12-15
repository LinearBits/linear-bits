import { useEffect } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { FREE_ROOM_HREF, requestWelcomeDock } from './freeRoom';

/**
 * Onboarding is the welcome dock on the free room now, so every `/start` link —
 * `#room`, `?pattern=…`, a referral share — lands on Two Sum with the dock
 * asked for. The URL is replaced, not pushed: Back from Two Sum must not
 * bounce through `/start` into the same forward again. (A referral code was
 * already parked at boot, before this ran.)
 */
function FreeRoomForward() {
  const { navigateToAppUrl } = useWorkspaceNavigation();
  useEffect(() => {
    requestWelcomeDock();
    navigateToAppUrl(FREE_ROOM_HREF, { replace: true });
  }, [navigateToAppUrl]);
  return null;
}

/** `/start` — forwards to the free room. */
export function OnboardingPage() {
  return <FreeRoomForward />;
}
