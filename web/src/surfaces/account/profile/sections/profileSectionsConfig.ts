import {
  BellRingIcon,
  BriefcaseBusinessIcon,
  CalendarClockIcon,
  ClipboardListIcon,
  CreditCardIcon,
  HardDriveIcon,
  LifeBuoyIcon,
  ShieldIcon,
  SparklesIcon,
  UserIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { resolveProfileOriginMode, type ActiveProductMode } from '@/lib/navigation/productMode';
import { searchForAppPage } from '@/lib/navigation/shareQuery';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { STORAGE_OAUTH_RETURN_KEYS } from '@/surfaces/account/settings/storageOAuthReturn';
import type { ProfileHue } from '@/components/shared/profileUi';

export type ProfileSectionId =
  | 'account'
  | 'data'
  | 'toolkit'
  | 'scheduling'
  | 'billing'
  | 'support'
  | 'notifications'
  | 'jobs'
  | 'integrations'
  | 'assignments'
  | 'sharing';

export type ProfileView = ProfileSectionId | 'billing-usage';

type ProfileSectionGroup = 'Account & data' | 'Learning & coaching' | 'Apps';

export const PROFILE_SECTIONS: readonly {
  id: ProfileSectionId;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  hue: ProfileHue;
  group: ProfileSectionGroup;
  flags?: readonly FeatureFlagKey[];
}[] = [
  {
    id: 'account',
    group: 'Account & data',
    hue: 'teal',
    label: 'Account',
    eyebrow: 'Profile',
    title: 'Account overview',
    description: 'Your identity and learning momentum, at a glance.',
    icon: UserIcon,
  },
  {
    id: 'data',
    group: 'Account & data',
    hue: 'emerald',
    label: 'Saved learning',
    eyebrow: 'Your data',
    title: 'Saved learning',
    description: 'Where your progress, notes, drafts, and plans are saved, and how to change it.',
    icon: HardDriveIcon,
  },
  {
    id: 'notifications',
    group: 'Account & data',
    hue: 'fuchsia',
    label: 'Notifications',
    eyebrow: 'Email & alerts',
    title: 'Notifications',
    description: 'Choose what reaches you from Learn and from Jobs, and how often.',
    icon: BellRingIcon,
  },
  {
    id: 'billing',
    group: 'Account & data',
    hue: 'amber',
    label: 'Plans & billing',
    eyebrow: 'Subscription',
    title: 'Plans & billing',
    description: 'Review your plan, purchases, and billing controls.',
    icon: CreditCardIcon,
    flags: ['billing'],
  },
  {
    id: 'support',
    group: 'Account & data',
    hue: 'cyan',
    label: 'Support',
    eyebrow: 'Help',
    title: 'Support & your data',
    description: 'Everything you have sent us, our replies, and your data controls.',
    icon: LifeBuoyIcon,
  },
  {
    id: 'toolkit',
    group: 'Learning & coaching',
    hue: 'violet',
    label: 'Interview toolkit',
    eyebrow: 'Jump back in',
    title: 'Interview toolkit',
    description: 'Open the right practice environment without leaving your profile.',
    icon: SparklesIcon,
  },
  {
    id: 'assignments',
    group: 'Learning & coaching',
    hue: 'orange',
    label: 'Assignments',
    eyebrow: 'From your coach',
    title: 'Assignments',
    description: 'See the focused work your coach has prepared for you.',
    icon: ClipboardListIcon,
    flags: ['coaching'],
  },
  {
    id: 'sharing',
    group: 'Learning & coaching',
    hue: 'rose',
    label: 'Evidence sharing',
    eyebrow: 'Privacy & coaching',
    title: 'Learning evidence',
    description: 'Choose what progress and practice evidence your coach can see.',
    icon: ShieldIcon,
    flags: ['coaching'],
  },
  {
    id: 'scheduling',
    group: 'Apps',
    hue: 'sky',
    label: 'Scheduling',
    eyebrow: 'Availability',
    title: 'Scheduling',
    description: 'Share interview availability and keep upcoming sessions organized.',
    icon: CalendarClockIcon,
    flags: ['interview'],
  },
  {
    id: 'jobs',
    group: 'Apps',
    hue: 'indigo',
    label: 'Jobs',
    eyebrow: 'Job search',
    title: 'Jobs preferences',
    description: 'Alerts and settings for your job search.',
    icon: BriefcaseBusinessIcon,
    flags: ['jobs'],
  },
  {
    id: 'integrations',
    group: 'Apps',
    hue: 'emerald',
    label: 'Integrations',
    eyebrow: 'Connections',
    title: 'Integrations',
    description: 'Manage the tools and services connected to your account.',
    icon: ZapIcon,
  },
];

export function isProfileSectionInMode(id: ProfileSectionId, mode: ActiveProductMode): boolean {
  switch (mode) {
    case 'erp':
      return id === 'account' || id === 'billing' || id === 'support' || id === 'integrations';
    case 'jobs':
      return (
        id === 'account' ||
        id === 'notifications' ||
        id === 'jobs' ||
        id === 'scheduling' ||
        id === 'billing' ||
        id === 'support' ||
        id === 'integrations'
      );
    case 'learn':
      return id !== 'jobs' && id !== 'scheduling';
  }
}

export function initialProfileView(): ProfileView {
  if (typeof window === 'undefined') return 'account';
  const params = new URLSearchParams(window.location.search);
  if (params.get('billing') === 'success' || params.get('credits') === 'success') return 'billing';
  if (params.get('tab') === 'billing-usage') return 'billing-usage';
  if (params.has('storageStatus')) return 'integrations';
  const hashView = window.location.hash.slice(1);
  if (PROFILE_SECTIONS.some((section) => section.id === hashView)) {
    return hashView as ProfileSectionId;
  }
  return 'account';
}

export function syncProfileViewUrl(
  view: ProfileView,
  mode: ActiveProductMode = resolveProfileOriginMode(),
): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const cleaned = searchForAppPage(url.search, 'profile');
  url.search = cleaned;
  if (mode !== 'learn') {
    url.searchParams.set('mode', mode);
  }
  if (view === 'billing-usage') {
    url.searchParams.set('tab', 'billing-usage');
    url.searchParams.delete('billing');
    url.searchParams.delete('credits');
    url.hash = '';
  } else {
    url.searchParams.delete('tab');
    if (view !== 'billing') {
      url.searchParams.delete('billing');
      url.searchParams.delete('credits');
    }
    url.hash = view === 'account' ? '' : view;
  }
  replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
}

/** The storage OAuth outcome is read once on mount; a reload must not show it again. */
export function dropStorageOAuthReturnFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!STORAGE_OAUTH_RETURN_KEYS.some((key) => url.searchParams.has(key))) return;
  for (const key of STORAGE_OAUTH_RETURN_KEYS) url.searchParams.delete(key);
  replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
}

export function formatMemberSince(iso: string | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
