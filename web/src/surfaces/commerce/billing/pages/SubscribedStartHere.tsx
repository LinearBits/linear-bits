import { useAppLink } from '@/hooks/useAppLink';
import { useProRelease } from '@/hooks/useProRelease';
import { proFeature, proFeaturePath, type ProFeatureId } from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { SUBSCRIBED_COPY as copy } from './subscribedCopy';

const FIRST_FEATURES: readonly ProFeatureId[] = [
  'hosted-runs',
  'practice-plans',
  'company-loops',
  'game-dojos',
  'language-solutions',
];
const SHOWN = 3;

/** Where a new member goes first, and the page that lists the rest. */
export function SubscribedStartHere() {
  const link = useAppLink();
  const { pagesOpen, featureOpen } = useProRelease();
  const features = FIRST_FEATURES.map(proFeature).filter(featureOpen).slice(0, SHOWN);
  if (!pagesOpen) return null;
  return (
    <nav className="subscribed-page__start" aria-label={copy.startHeading}>
      <h2>{copy.startHeading}</h2>
      <ul>
        {features.map(({ id, icon: Icon, title, tagline }) => (
          <li key={id}>
            <Icon aria-hidden />
            <span>
              <a {...link(proFeaturePath(id))}>{title}</a>
              <span>{tagline}</span>
            </span>
          </li>
        ))}
      </ul>
      <a {...link(pagePath('pro'))}>{copy.allFeatures}</a>
    </nav>
  );
}
