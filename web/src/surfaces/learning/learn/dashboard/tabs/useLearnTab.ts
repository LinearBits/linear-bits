import { useCallback, useEffect, useState } from 'react';
import { getHashBody, subscribeAppUrl, writeAppUrl } from '@/lib/navigation/appRoute';

export type LearnTabId = 'overview' | 'collaboration' | 'scheduling' | 'certifications' | 'scratch';

export function parseLearnTabFromHash(
  hash = typeof location !== 'undefined' ? location.hash : '',
): LearnTabId {
  const body = getHashBody(hash).toLowerCase();
  if (
    body.startsWith('collaboration') ||
    body.startsWith('boards') ||
    body.startsWith('interviews')
  ) {
    return 'collaboration';
  }
  if (
    body.startsWith('scheduling') ||
    body.startsWith('schedule') ||
    body.startsWith('calendly') ||
    body.startsWith('events') ||
    body.startsWith('availability') ||
    body === 'calendars' ||
    body.startsWith('bookings')
  ) {
    return 'scheduling';
  }
  if (
    body.startsWith('certifications') ||
    body.startsWith('certificates') ||
    body.startsWith('credentials')
  ) {
    return 'certifications';
  }
  if (body.startsWith('scratch') || body.startsWith('my-scratch')) {
    return 'scratch';
  }
  return 'overview';
}

export function useLearnTab(defaultTab: LearnTabId = 'overview') {
  const [activeTab, setActiveTabState] = useState<LearnTabId>(() => {
    if (typeof location === 'undefined') return defaultTab;
    return parseLearnTabFromHash(location.hash);
  });

  const selectTab = useCallback((tab: LearnTabId) => {
    setActiveTabState(tab);
    if (typeof location !== 'undefined') {
      const current = parseLearnTabFromHash(location.hash);
      if (current !== tab) {
        // Overview can be clean #overview or empty hash
        const hashBody = tab === 'overview' ? 'overview' : tab;
        writeAppUrl('learn', hashBody, { replace: false });
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSync = () => {
      const parsed = parseLearnTabFromHash(window.location.hash);
      setActiveTabState(parsed);
    };

    window.addEventListener('hashchange', handleSync);
    window.addEventListener('popstate', handleSync);
    const unsubscribeAppUrl = subscribeAppUrl(handleSync);

    return () => {
      window.removeEventListener('hashchange', handleSync);
      window.removeEventListener('popstate', handleSync);
      unsubscribeAppUrl();
    };
  }, []);

  return { activeTab, selectTab };
}
