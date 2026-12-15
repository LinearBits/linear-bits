import { ArrowRight, Sparkles } from 'lucide-react';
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
          <Sparkles
            aria-hidden="true"
            className="mr-1.5 inline size-4 align-[-2px] text-[var(--accent)]"
          />
          Save your progress
        </strong>
        <span>
          With Pro, you can track completed problems, schedule reviews and earn certificates.
        </span>
      </div>
      <button type="button" className="arcade-btn arcade-btn--solid" onClick={onPersonalize}>
        {needsSignIn ? 'Sign in to save' : 'Unlock Pro'}
        <ArrowRight aria-hidden="true" />
      </button>
      <div className="arcade-save__extras">
        <QuotaWarningBanner />
        <ProAllowanceHud compact />
      </div>
    </section>
  );
}
