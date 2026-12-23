import { CrownIcon } from 'lucide-react';
import { Button, PageContainer, WorkspacePageHeader } from '@linearbits/design';
import { useAppLink } from '@/hooks/useAppLink';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { PRO_FEATURE_GROUPS, proFeaturesIn } from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { ProFeatureActionButton } from '../components/ProFeatureActionButton';
import { ProFeatureRow } from '../components/ProFeatureRow';
import { ProNextSteps } from '../components/ProNextSteps';
import { viewerNote } from '../components/viewerNote';
import { useProFeatureAccess } from '../hooks/useProFeatureAccess';
import { signInAction, useProFeatureAction } from '../hooks/useProFeatureAction';
import { useProFeatureUsage } from '../hooks/useProFeatureUsage';
import { useProPlan, type ProPlan } from '../hooks/useProPlan';

function subtitle({ viewer, planName }: ProPlan): string {
  switch (viewer) {
    case 'staff':
      return 'This account has every feature. Nothing is counted.';
    case 'member':
      return `${planName} is active. Open any feature below.`;
    case 'free':
      return `Every problem and lesson is free. ${planName} adds the features below.`;
    case 'guest':
      return `Learning is free. See what a free account and ${planName} add.`;
    default:
      return viewerNote(viewer) ?? 'Checking your plan…';
  }
}

export function ProHubPage() {
  useSeoRoute('pro');
  useAppHeader({ title: 'Pro features' });
  const plan = useProPlan();
  const accessFor = useProFeatureAccess();
  const usageFor = useProFeatureUsage();
  const actionFor = useProFeatureAction(plan.planName);
  const upgrade = useOptionalPremiumUpgrade();
  const link = useAppLink();
  const sells = plan.viewer === 'free' || plan.viewer === 'guest';

  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain bg-studio">
      <WorkspacePageHeader
        containerSize="default"
        icon={<CrownIcon className="size-4" aria-hidden />}
        title={`${plan.planName} features`}
        subtitle={subtitle(plan)}
        actions={
          <>
            <Button asChild variant="default" size="sm" className="pointer-coarse:min-h-11">
              <a
                {...link(
                  sells
                    ? `${pagePath('pricing')}#compare`
                    : `${pagePath('profile')}?tab=billing-usage`,
                )}
              >
                {sells ? 'Compare plans' : 'Billing and usage'}
              </a>
            </Button>
            {plan.viewer === 'free' && upgrade ? (
              <Button
                variant="primary"
                size="sm"
                className="pointer-coarse:min-h-11"
                onClick={() => upgrade.open({ source: 'pro:hub', planId: 'pro' })}
              >
                Upgrade to {plan.planName}
              </Button>
            ) : null}
            {plan.viewer === 'guest' || plan.viewer === 'session-expired' ? (
              <ProFeatureActionButton
                action={signInAction('pro:hub', plan.viewer === 'session-expired')}
                variant="primary"
              />
            ) : null}
          </>
        }
      />
      <PageContainer size="default" className="space-y-8 py-6">
        <ProNextSteps />
        {PRO_FEATURE_GROUPS.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`pro-group-${group.id}`}
            className="grid gap-3 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-8"
          >
            <div className="min-w-0">
              <h2 id={`pro-group-${group.id}`} className="text-base font-medium text-ink">
                {group.label}
              </h2>
              <p className="mt-1 text-pretty text-[0.8125rem] leading-snug text-ink3">
                {group.summary}
              </p>
            </div>
            <ul className="min-w-0 divide-y divide-border-muted overflow-hidden rounded-lg border border-border-default bg-surface-100">
              {proFeaturesIn(group.id).map((feature) => {
                const access = accessFor(feature);
                return (
                  <ProFeatureRow
                    key={feature.id}
                    feature={feature}
                    access={access}
                    action={actionFor(feature, access)}
                    usage={usageFor(feature)}
                    planName={plan.planName}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </PageContainer>
    </div>
  );
}
