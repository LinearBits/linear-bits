import { useCallback } from 'react';
import { ArrowRightIcon, ChevronRightIcon } from 'lucide-react';
import { PageContainer, WorkspacePageHeader } from '@linearbits/design';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAppLink } from '@/hooks/useAppLink';
import { usePageSeo } from '@/hooks/usePageSeo';
import { useProRelease } from '@/hooks/useProRelease';
import {
  PRO_FEATURE_GROUPS,
  proCopy,
  proEntryHref,
  proFeaturePath,
  proFeaturesIn,
  type ProFeature,
  type ProFeatureId,
} from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { pageTitle } from '@/lib/seo/site';
import { cn } from '@/lib/utils/cn';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { ProAccessBadge } from '../components/ProAccessBadge';
import { ProFeatureActionButton } from '../components/ProFeatureActionButton';
import { ProPanel } from '../components/ProPanel';
import { ProUsagePanel } from '../components/ProUsagePanel';
import { viewerNote } from '../components/viewerNote';
import { canOpenProFeature, type ProAccess } from '../hooks/proAccess';
import { useProFeatureAccess } from '../hooks/useProFeatureAccess';
import { useProFeatureAction } from '../hooks/useProFeatureAction';
import { useProFeatureUsage } from '../hooks/useProFeatureUsage';
import { useProPlan, type ProPlan } from '../hooks/useProPlan';

const LINK_CLS =
  'rounded-sm text-[0.8125rem] font-medium text-ink no-underline hover:underline pointer-coarse:min-h-11';

function accessNote(access: ProAccess, { planName, viewer }: ProPlan): string | null {
  switch (access) {
    case 'limited':
      return `Your plan includes some of this. ${planName} gives you more.`;
    case 'signed-out':
      return 'Start with a free account. You can upgrade later.';
    case 'session-expired':
    case 'unconfirmed':
      return viewerNote(viewer);
    case 'unavailable':
      return 'This feature is not available on your account yet.';
    default:
      return null;
  }
}

export function ProFeaturePage({ feature }: { feature: ProFeature<ProFeatureId> }) {
  usePageSeo({
    title: pageTitle(feature.title),
    description: feature.tagline,
    path: proFeaturePath(feature.id),
    robots: 'noindex,nofollow',
  });
  const { navigateToAppUrl } = useWorkspaceNavigation();
  const backToHub = useCallback(() => void navigateToAppUrl(pagePath('pro')), [navigateToAppUrl]);
  useAppHeader({ title: feature.title, onBack: backToHub, backLabel: 'All Pro features' });

  const plan = useProPlan();
  const { planName, freeCovers, facts } = plan;
  const { entryOpen } = useProRelease();
  const access = useProFeatureAccess()(feature);
  const usage = useProFeatureUsage()(feature);
  const actionFor = useProFeatureAction(planName);
  const action = actionFor(feature, access);
  const upgradeAction = actionFor(feature, 'locked');
  const link = useAppLink();

  const Icon = feature.icon;
  const open = canOpenProFeature(access);
  const note = accessNote(access, plan);
  const links = open ? (feature.links ?? []).filter(entryOpen) : [];
  const group = PRO_FEATURE_GROUPS.find(({ id }) => id === feature.group);
  const related = proFeaturesIn(feature.group).filter(({ id }) => id !== feature.id);

  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain bg-studio">
      <WorkspacePageHeader
        containerSize="default"
        icon={<Icon className="size-4" aria-hidden />}
        title={feature.title}
        subtitle={feature.tagline}
        meta={<ProAccessBadge access={access} planName={planName} />}
        actions={
          <>
            {access === 'limited' && upgradeAction ? (
              <ProFeatureActionButton action={upgradeAction} variant="default" size="sm" />
            ) : null}
            {action ? <ProFeatureActionButton action={action} variant="primary" size="sm" /> : null}
          </>
        }
      />
      <PageContainer size="default" className="py-6">
        {note ? (
          <p role="status" className="mb-4 text-[0.8125rem] text-ink2">
            {note}
          </p>
        ) : null}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0 space-y-4">
            <ProPanel title="What you get">
              <dl className="space-y-4">
                {feature.details.map((detail) => (
                  <div key={detail.title}>
                    <dt className="text-sm font-medium text-ink">{detail.title}</dt>
                    <dd className="mt-0.5 max-w-[64ch] text-pretty text-[0.8125rem] leading-relaxed text-ink2">
                      {detail.body}
                    </dd>
                  </div>
                ))}
              </dl>
            </ProPanel>
            <ProPanel title="How to use it">
              <ol className="space-y-3">
                {feature.steps.map((step, index) => (
                  <li key={step} className="flex gap-3 text-[0.8125rem] leading-relaxed text-ink2">
                    <span
                      aria-hidden
                      className="grid size-6 shrink-0 place-items-center rounded-md border border-border-muted bg-surface-75 text-xs font-medium tabular-nums text-ink"
                    >
                      {index + 1}
                    </span>
                    <span className="max-w-[64ch] pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </ProPanel>
          </div>

          <div className="min-w-0 space-y-4">
            <ProPanel title={`Free and ${planName}`}>
              <dl className="space-y-4">
                <div>
                  <dt className="text-xs font-medium text-ink3">Free</dt>
                  <dd className="mt-0.5 text-pretty text-[0.8125rem] leading-relaxed text-ink2">
                    {freeCovers(feature)
                      ? 'Included in the Free plan.'
                      : proCopy(feature.free, facts)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-accent-text">{planName}</dt>
                  <dd className="mt-0.5 text-pretty text-[0.8125rem] leading-relaxed text-ink">
                    {proCopy(feature.pro, facts)}
                  </dd>
                </div>
              </dl>
            </ProPanel>
            {open && usage.length > 0 ? (
              <ProPanel title="Your allowance">
                <ProUsagePanel rows={usage} />
              </ProPanel>
            ) : null}
            {links.length > 0 ? (
              <ProPanel title="Also here">
                <ul className="space-y-2">
                  {links.map((entry) => (
                    <li key={entry.label}>
                      <a
                        {...link(proEntryHref(entry))}
                        className={cn(focusRing, LINK_CLS, 'inline-flex items-center gap-1.5')}
                      >
                        {entry.label}
                        <ArrowRightIcon
                          className="size-3.5 text-ink3 rtl:-scale-x-100"
                          aria-hidden
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </ProPanel>
            ) : null}
            <ProPanel title={group?.label ?? 'Related'}>
              <ul className="-my-1">
                {related.map((other) => (
                  <li key={other.id}>
                    <a
                      {...link(proFeaturePath(other.id))}
                      className={cn(
                        focusRing,
                        LINK_CLS,
                        'flex items-center justify-between gap-3 py-1.5',
                      )}
                    >
                      {other.title}
                      <ChevronRightIcon
                        className="size-3.5 text-ink3 rtl:-scale-x-100"
                        aria-hidden
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </ProPanel>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
