import { Loader2Icon, LockIcon, ArrowRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from '@/shell/studioChrome';
import { countLabel } from '@/lib/utils/plural';
import { formatMinutes } from './cards/CardChrome';
import { PlanCompanyTags } from './cards/PlanCompanyTags';
import { PlanArt } from './planArt';
import type { PlanItemsAccess } from './planState/usePlanItemsAccess';
import type { PlanTemplateView } from './data/planTemplatesApi';
import { usePlanTemplateImpression } from './usePlanTemplateImpression';

/**
 * Access beyond the curated Free Practice Plan. Every authored problem is free
 * (migration 464) and no problem is priced in tokens (migration 270); Pro is
 * hosted runs and learning saved to the account.
 */
export function freePracticeBeyond(): string {
  return 'Every problem in the library is free with an account, with progress saved in this browser; Pro adds hosted runs, AI coaching, and saves your progress to your account';
}

export function FreePracticeHero({
  template,
  busy,
  disabled,
  access,
  forMock = false,
  onUse,
}: {
  template: PlanTemplateView;
  busy: boolean;
  disabled: boolean;
  access: PlanItemsAccess;
  forMock?: boolean;
  onUse: (template: PlanTemplateView) => void;
}) {
  const impressionRef = usePlanTemplateImpression<HTMLElement>(template.id);
  const { lockedCount, signInUnlocks } = access;
  return (
    <section
      ref={impressionRef}
      className="plans-hub__free-hero"
      aria-labelledby="free-practice-title"
    >
      <div className="plans-hub__hero-art">
        <PlanArt artId={template.id} fit="contain" className="absolute inset-0 h-full w-full" />
      </div>

      <div className="plans-hub__free-hero-copy">
        <span className={cn(studioChrome.metaLabel, 'text-accent')}>Free collection</span>
        <h2 id="free-practice-title">{template.title}</h2>
        <p className={cn('text-ink2', chromeText.sm)}>
          {forMock
            ? 'Choose this set for your timed mock interview. The clock starts when you press Start.'
            : signInUnlocks && lockedCount > 0
              ? 'Explore the collection as a guest and sign in to open the full plan.'
              : template.tagline}
        </p>
        <div className="plans-hub__free-hero-meta">
          <span className="font-mono tabular-nums">
            {countLabel(template.problemCount, 'problem')}
          </span>
          {template.totalEstimatedMinutes > 0 ? (
            <span className="font-mono tabular-nums">
              about {formatMinutes(template.totalEstimatedMinutes)}
            </span>
          ) : null}
          {lockedCount > 0 && signInUnlocks ? (
            // The card advertises the whole plan, so it also has to say what
            // a signed-out visitor can actually open of it today.
            <span className="inline-flex items-center gap-1">
              <LockIcon className="h-3 w-3" aria-hidden />
              {countLabel(lockedCount, 'problem')} {lockedCount === 1 ? 'needs' : 'need'} a free
              account
            </span>
          ) : null}
          <PlanCompanyTags itemIds={template.itemIds} compact flush />
        </div>
        <p className={cn('text-ink3', chromeText.xs)}>{freePracticeBeyond()}.</p>
      </div>

      <button
        tabIndex={0}
        type="button"
        aria-haspopup="dialog"
        onClick={() => onUse(template)}
        disabled={disabled || busy || template.problemCount === 0}
        className="plans-hub__free-hero-cta"
      >
        {forMock ? 'Preview this mock interview set' : 'Explore the free plan'}
        {busy ? (
          <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <ArrowRightIcon className="h-4 w-4" aria-hidden />
        )}
      </button>
    </section>
  );
}
