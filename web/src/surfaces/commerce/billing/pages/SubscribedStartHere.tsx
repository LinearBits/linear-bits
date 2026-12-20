import { useAppLink } from '@/hooks/useAppLink';
import { proFeature, proFeaturePath, type ProFeatureId } from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { SUBSCRIBED_COPY as copy } from './subscribedCopy';

const FIRST_FEATURES: readonly ProFeatureId[] = ['hosted-runs', 'practice-plans', 'company-loops'];

/** Where a new member goes first, and the page that lists the rest. */
export function SubscribedStartHere() {
  const link = useAppLink();
  return (
    <nav className="subscribed-page__start" aria-label={copy.startHeading}>
      <h2>{copy.startHeading}</h2>
      <ul>
        {FIRST_FEATURES.map((id) => {
          const { icon: Icon, title, tagline } = proFeature(id);
          return (
            <li key={id}>
              <Icon aria-hidden />
              <span>
                <a {...link(proFeaturePath(id))}>{title}</a>
                <span>{tagline}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <a {...link(pagePath('pro'))}>{copy.allFeatures}</a>
    </nav>
  );
}
