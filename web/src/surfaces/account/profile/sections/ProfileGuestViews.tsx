import { useRef, type RefObject, type ReactNode } from 'react';
import {
  CalendarClockIcon,
  CheckIcon,
  ShieldIcon,
  SparklesIcon,
  UserIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { Notice } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { AuthButton } from '@/shell/auth/AuthButton';
import { LocalSaveNotice } from '@/shell/auth/LocalSaveNotice';
import { AuthGatePreview } from '@/shell/auth/AuthGatePreview';
import { ProductAuthGate } from '@/shell/auth/ProductAuthGate';
import { GlyphBook, GlyphLayers, GlyphLoop } from '@/surfaces/marketing/home/LandingIcons';
import {
  formatPendingSummary,
  getPendingGuestCounts,
  hasPendingGuestData,
} from '@/store/guestPersistence';
import { InterviewToolkitGrid } from '@/surfaces/career/interview/InterviewToolkitGrid';
import { useInterviewToolkitNavigation } from '@/surfaces/career/interview/useInterviewToolkitNavigation';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { IconChip, type ProfileHue } from '@/components/shared/profileUi';

export function SignInGate({ mode = 'learn' }: { mode?: ActiveProductMode }) {
  const freeTierText = useFreeTierCopy();
  if (mode !== 'learn') {
    const isErp = mode === 'erp';
    return (
      <ProductAuthGate
        variant="profile"
        icon={<UserIcon className="h-6 w-6" strokeWidth={1.5} />}
        eyebrow="Your account"
        title={
          isErp
            ? 'Sign in to manage your ERP account.'
            : 'Sign in to manage your Linear Jobs profile.'
        }
        lede={
          isErp
            ? 'Access company workspaces, billing, support, and connected integrations from one place.'
            : 'Manage job search alerts, scheduling links, billing, and connected assistants.'
        }
        headingLevel="h1"
        features={[
          { icon: <ShieldIcon className="h-5 w-5" />, label: 'Account settings & security' },
          { icon: <ZapIcon className="h-5 w-5" />, label: 'Billing & connected integrations' },
        ]}
      />
    );
  }
  return (
    <ProductAuthGate
      variant="profile"
      icon={<UserIcon className="h-6 w-6" strokeWidth={1.5} />}
      eyebrow="Your account"
      title="Keep your learning with Pro."
      lede={freeTierText.profileLede}
      headingLevel="h1"
      features={[
        {
          icon: <GlyphBook className="h-5 w-5" />,
          label: 'Pro saves your notes and preferences',
        },
        { icon: <GlyphLayers className="h-5 w-5" />, label: 'Pro syncs your practice progress' },
        { icon: <GlyphLoop className="h-5 w-5" />, label: 'Pro keeps insights and certificates' },
      ]}
      preview={
        <AuthGatePreview
          eyebrow="Your profile"
          eyebrowIcon={<SparklesIcon className="h-4 w-4" />}
          progressWidth="64%"
          rows={[
            {
              icon: <GlyphBook className="h-5 w-5" />,
              title: 'Problem notes',
              subtitle: 'Saved in this browser, or your account with Pro',
              trailing: 'bars',
            },
            {
              icon: <GlyphLayers className="h-5 w-5" />,
              title: 'Practice',
              subtitle: 'Free to use, saved as you go',
              trailing: 'timer',
              timerLabel: '3',
            },
            {
              icon: <GlyphLoop className="h-5 w-5" />,
              title: 'Learning progress',
              subtitle: 'Saved across devices with Pro',
              trailing: 'pulse',
            },
          ]}
        />
      }
    />
  );
}

function ProfileGuestHeroSvg() {
  return (
    <svg
      viewBox="0 0 280 156"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="6"
        y="6"
        width="268"
        height="144"
        rx="14"
        strokeWidth="1.2"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
      />
      <rect
        x="16"
        y="16"
        width="124"
        height="124"
        rx="10"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <circle
        cx="78"
        cy="60"
        r="26"
        fill="none"
        strokeWidth="5"
        style={{ stroke: 'var(--panel2)' }}
      />
      <circle
        cx="78"
        cy="60"
        r="26"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="124 40"
        transform="rotate(-90 78 60)"
        style={{ stroke: 'var(--accent)' }}
      />
      <circle cx="78" cy="60" r="16" style={{ fill: 'var(--accentbg)' }} />
      <rect x="68" y="57" width="20" height="6" rx="3" style={{ fill: 'var(--accent)' }} />
      <rect x="40" y="98" width="76" height="5" rx="2.5" style={{ fill: 'var(--text)' }} />
      <rect x="50" y="108" width="56" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />
      <rect x="34" y="120" width="88" height="10" rx="5" style={{ fill: 'var(--goodbg)' }} />
      <rect x="48" y="123.5" width="60" height="3" rx="1.5" style={{ fill: 'var(--good)' }} />

      <rect
        x="148"
        y="16"
        width="116"
        height="36"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <circle cx="162" cy="34" r="6" style={{ fill: 'var(--accentbg)' }} />
      <circle cx="162" cy="34" r="2.5" style={{ fill: 'var(--accent)' }} />
      <rect x="174" y="28" width="62" height="4.5" rx="2.25" style={{ fill: 'var(--text)' }} />
      <rect x="174" y="36" width="46" height="3.5" rx="1.75" style={{ fill: 'var(--text-3)' }} />

      <rect
        x="148"
        y="60"
        width="116"
        height="36"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <circle cx="162" cy="78" r="6" style={{ fill: 'var(--goodbg)' }} />
      <circle cx="162" cy="78" r="2.5" style={{ fill: 'var(--good)' }} />
      <rect x="174" y="72" width="70" height="4.5" rx="2.25" style={{ fill: 'var(--text)' }} />
      <rect x="174" y="80" width="52" height="3.5" rx="1.75" style={{ fill: 'var(--text-3)' }} />

      <rect
        x="148"
        y="104"
        width="116"
        height="36"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--accent)' }}
      />
      <circle cx="162" cy="122" r="6" style={{ fill: 'var(--accentbg)' }} />
      <path
        d="M159.5 122 L161.5 124 L165 120"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--accent)' }}
      />
      <rect x="174" y="116" width="66" height="4.5" rx="2.25" style={{ fill: 'var(--text)' }} />
      <rect x="174" y="124" width="54" height="3.5" rx="1.75" style={{ fill: 'var(--text-3)' }} />
    </svg>
  );
}

const GUEST_PROFILE_FEATURES: readonly {
  title: string;
  badge: string;
  description: string;
  icon: LucideIcon;
  hue: ProfileHue;
  highlights: readonly string[];
}[] = [
  {
    title: 'Momentum, XP & smart reminders',
    badge: 'Account & pace',
    description:
      'Track your level and XP across rooms and reviews, and configure daily or weekly email reminders in your timezone.',
    icon: ZapIcon,
    hue: 'teal',
    highlights: ['Level & XP progression', 'Timezone-aware email nudges'],
  },
  {
    title: 'Synced vault, notes & reviews',
    badge: 'Pro sync',
    description:
      'Keep your problem notes, bookmarks, custom #tags, and FSRS spaced-repetition schedule synced across every browser.',
    icon: UserIcon,
    hue: 'violet',
    highlights: ['Markdown notes & #tags', 'FSRS spaced-review queue'],
  },
  {
    title: 'Interviews & booking links',
    badge: 'Host & schedule',
    description:
      'Publish shareable /book/ links, auto-provision live interview rooms, and keep every candidate rubric scorecard.',
    icon: CalendarClockIcon,
    hue: 'sky',
    highlights: ['Shareable /book/ URLs', 'Live code + whiteboard rooms'],
  },
  {
    title: 'Coach assignments & privacy',
    badge: 'Privacy-first',
    description:
      'Receive targeted practice sets from coaches, control granular evidence-sharing scopes, and claim signed certificates.',
    icon: ShieldIcon,
    hue: 'rose',
    highlights: ['Private by default', 'Signed DSA credentials'],
  },
];

export function NotificationGroup({
  title,
  description,
  icon,
  hue,
  children,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  hue: ProfileHue;
  children: ReactNode;
}) {
  return (
    <section aria-label={`${title} notifications`} data-hue={hue} className="space-y-3">
      <div className="flex items-center gap-2.5">
        <IconChip icon={icon} size="sm" />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <p className="text-xs text-ink3">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function ProfileSection({
  headingRef,
  eyebrow,
  title,
  icon,
  hue,
  children,
}: {
  headingRef?: RefObject<HTMLHeadingElement | null>;
  eyebrow: string;
  title: string;
  icon: LucideIcon;
  hue?: ProfileHue;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4" data-hue={hue}>
      <div className="flex items-center gap-3">
        <IconChip icon={icon} />
        <div>
          <span className="pf-eyebrow block">{eyebrow}</span>
          <h2
            ref={headingRef}
            tabIndex={headingRef ? -1 : undefined}
            className="scroll-mt-4 text-base font-semibold tracking-tight text-ink"
          >
            {title}
          </h2>
        </div>
      </div>
      {children}
    </section>
  );
}

export function GuestProfilePreview({
  showToolkit,
  mode = 'learn',
}: {
  showToolkit: boolean;
  mode?: ActiveProductMode;
}) {
  const toolkitHeading = useRef<HTMLHeadingElement>(null);
  const openTool = useInterviewToolkitNavigation();
  if (mode !== 'learn') {
    return <SignInGate mode={mode} />;
  }
  const counts = getPendingGuestCounts();
  const pending = formatPendingSummary(counts);

  return (
    <div
      className="profile-app mx-auto w-full max-w-[76rem] shrink-0 space-y-6 px-4 py-6 sm:px-6 lg:px-8"
      data-hue="teal"
    >
      <LocalSaveNotice feature="Your profile" floating />

      {hasPendingGuestData() ? (
        <Notice
          badge="Pending sync"
          badgeTone="warning"
          title="Data saved on this device"
          description={
            pending
              ? `You have ${pending} waiting to sync. Sign in and get Pro to save them to your account.`
              : 'Sign in and get Pro to sync your local work to your account.'
          }
          className="max-w-lg"
        />
      ) : null}

      <section className="pf-card overflow-hidden">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          <div className="flex flex-col items-start gap-3 md:col-span-7">
            <p className="pf-eyebrow">Your account</p>
            <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
              Keep your learning with Pro
            </h1>
            <p className={cn('max-w-lg text-ink2', chromeText.sm)}>
              Every problem, lesson, and Python reference solution is free with an account, and your
              work saves in this browser as you go. Go Pro to sync notes, reviews, plans, and
              progress across devices and run hosted verification.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5" aria-hidden="true">
              {['Cross-device sync', 'Hosted code runs', 'AI Coach', 'Verifiable certificates'].map(
                (pill) => (
                  <span key={pill} className="pf-pill">
                    <CheckIcon className="h-3 w-3" />
                    {pill}
                  </span>
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <AuthButton variant="default" signInLabel="Sign in" signInTab="signup" />
              {showToolkit ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="rounded-md border border-edge bg-panel px-3 py-2 text-sm font-medium text-ink hover:bg-panel2 focus-visible:outline-accent"
                  onClick={() => toolkitHeading.current?.focus()}
                >
                  Browse practice tools
                </button>
              ) : null}
            </div>
          </div>
          <div className="md:col-span-5">
            <div className="pf-inset overflow-hidden !p-2">
              <ProfileGuestHeroSvg />
            </div>
          </div>
        </div>
      </section>

      <ProfileSection eyebrow="What lives here" title="Everything in your account" icon={UserIcon}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-3">
          {GUEST_PROFILE_FEATURES.map((feat) => (
            <div
              key={feat.title}
              data-hue={feat.hue}
              className="pf-card flex min-w-0 flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <IconChip icon={feat.icon} />
                  <span className="pf-pill">{feat.badge}</span>
                </div>
                <p className="pf-card__title mt-3">{feat.title}</p>
                <p className="pf-card__desc">{feat.description}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 border-t border-edge pt-3" aria-hidden="true">
                {feat.highlights.map((chip) => (
                  <span key={chip} className="pf-pill" data-tone="muted">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </ProfileSection>

      {showToolkit ? (
        <ProfileSection
          headingRef={toolkitHeading}
          eyebrow="Jump back in"
          title="Interview toolkit"
          icon={SparklesIcon}
          hue="violet"
        >
          <InterviewToolkitGrid onSelect={openTool} showLabel={false} />
        </ProfileSection>
      ) : null}
    </div>
  );
}
