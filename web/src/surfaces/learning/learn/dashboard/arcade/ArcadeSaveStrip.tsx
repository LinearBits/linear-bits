import { SparklesIcon } from 'lucide-react';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';

/**
 * The one line an account that does not save yet sees under the arcade, in
 * place of the old wall of locked widget previews: what saving adds, and the
 * single action that turns it on.
 */
export function ArcadeSaveStrip({
  needsSignIn,
  onPersonalize,
}: {
  needsSignIn: boolean;
  onPersonalize: () => boolean;
}) {
  return (
    <section className="arcade-save" aria-labelledby="arcade-save-title">
      <div className="arcade-save__copy">
        <strong id="arcade-save-title">
          <SparklesIcon aria-hidden="true" className="arcade-save__icon" />
          {needsSignIn ? 'Keep your progress synced' : 'Unlock personalized study tracking'}
        </strong>
        <span>
          {needsSignIn
            ? 'Sign in to save completed problems and game stars. Upgrade to Pro anytime for scheduled reviews and certificates.'
            : 'Upgrade to Pro for scheduled reviews, readiness insights, and certificates.'}
        </span>
      </div>
      <button
        tabIndex={0}
        type="button"
        className="arcade-btn arcade-btn--secondary"
        onClick={onPersonalize}
      >
        {needsSignIn ? 'Sign in to save' : 'Unlock Pro'}
      </button>
      <div className="arcade-save__extras">
        <QuotaWarningBanner />
        <ProAllowanceHud compact />
      </div>
    </section>
  );
}
