import { useEffect, useState } from 'react';
import {
  isFeedbackAvailable,
  openFeedbackDialog,
  subscribeFeedbackAvailability,
} from '@linearbits/shared/feedback/feedbackBus';
import { PageView } from '@/surfaces/marketing/pages/PageView';
import { pathnameRest, subscribeAppUrl } from '@/lib/navigation/appRoute';

/** The CMS slug seeded by migration 289. */
export const HELP_PAGE_SLUG = 'help';

/**
 * `/help/refund` is the Help page with the refund request form already open
 * and preset to the `refund` kind (migration 290), so the "ask for a refund"
 * line on the page and the link in billing mail land one click from sending.
 */
export function isRefundRequestPath(pathname: string): boolean {
  return pathnameRest(pathname) === 'help/refund';
}

export function HelpPage() {
  const [, setUrlTick] = useState(0);
  const pathname = typeof location === 'undefined' ? '' : location.pathname;
  useEffect(() => {
    const sync = () => setUrlTick((n) => n + 1);
    window.addEventListener('popstate', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsub();
    };
  }, []);
  useEffect(() => {
    if (!isRefundRequestPath(pathname)) return;
    let opened = false;
    const openWhenAvailable = (available: boolean) => {
      if (!available || opened) return;
      opened = true;
      openFeedbackDialog({
        kind: 'refund',
        extra: { entry: 'help-refund' },
      });
    };
    const unsubscribe = subscribeFeedbackAvailability(openWhenAvailable);
    openWhenAvailable(isFeedbackAvailable());
    return unsubscribe;
  }, [pathname]);
  return <PageView slug={HELP_PAGE_SLUG} />;
}
