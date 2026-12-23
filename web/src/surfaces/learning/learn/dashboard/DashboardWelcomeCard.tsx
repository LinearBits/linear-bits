import { useMemo, useState } from 'react';
import { MapIcon, PlayIcon, SmartphoneIcon, XIcon } from 'lucide-react';
import { isProOnlyProblem } from '@/content/catalogLock';
import { useLiveCatalog } from '@/content/catalogStore';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import './dashboard-command-center.css';

const CORE_LOOP_STEPS = ['Learn', 'Run', 'Review'];

interface DashboardWelcomeCardProps {
  onOpenProblem: (id: string) => void;
  onEnterPlans: () => void;
  onEnterMobile: () => void;
  /** Optional bridge into `/start` for first-time visitors. */
  onEnterOnboarding?: () => void;
  onDismiss?: () => void;
}

export function DashboardWelcomeCard({
  onOpenProblem,
  onEnterPlans,
  onEnterMobile,
  onEnterOnboarding,
  onDismiss,
}: DashboardWelcomeCardProps) {
  const catalog = useLiveCatalog();
  const { config: siteConfig } = useSiteConfig();
  const mobileEnabled = useFeatureFlag('mobile');
  const [dismissed, setDismissed] = useState(
    () => readStorageText(STORAGE_KEYS.LEARN_WELCOME_DISMISSED, null) === '1',
  );
  const starter = useMemo(() => {
    const items = catalog.topics.flatMap((topic) => topic.items);
    const freeIds = (siteConfig.freeAccess?.itemIds ?? FREE_PRACTICE_ITEM_IDS) as readonly string[];
    return (
      items.find(
        (item) =>
          item.kind === 'problem' &&
          item.curriculumRole !== 'reference' &&
          freeIds.includes(item.id) &&
          !isProOnlyProblem(item),
      ) ??
      items.find(
        (item) =>
          item.kind === 'problem' && item.curriculumRole !== 'reference' && !isProOnlyProblem(item),
      ) ??
      items.find((item) => item.curriculumRole !== 'reference' && !isProOnlyProblem(item))
    );
  }, [catalog, siteConfig.freeAccess?.itemIds]);
  if (dismissed) return null;

  const dismiss = () => {
    writeStorageText(STORAGE_KEYS.LEARN_WELCOME_DISMISSED, '1');
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <section className="learning-welcome" aria-label="Welcome to the learning hub">
      <button
        tabIndex={0}
        type="button"
        className="learning-welcome__dismiss"
        aria-label="Dismiss welcome"
        onClick={dismiss}
      >
        <XIcon />
      </button>
      <div className="learning-welcome__intro">
        <h2>Remember the pattern on interview day</h2>
        <p>
          {mobileEnabled
            ? 'Walk a memory room, rebuild the code notes-away, review on a schedule, then drill the same rooms in Swipe mode. Every step feeds the next.'
            : 'Walk a memory room, rebuild the code notes-away, then review on a schedule. Every step feeds the next.'}
        </p>
      </div>
      <ol className="learning-welcome__loop" aria-label="The study loop">
        {[...CORE_LOOP_STEPS, ...(mobileEnabled ? ['Swipe mode'] : [])].map((step) => (
          <li key={step}>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="learning-welcome__actions">
        {onEnterOnboarding ? (
          <button
            tabIndex={0}
            type="button"
            className="learning-welcome__action learning-welcome__action--primary"
            onClick={() => onEnterOnboarding()}
          >
            <PlayIcon aria-hidden="true" /> Walk your first room (3 min)
          </button>
        ) : starter ? (
          <button
            tabIndex={0}
            type="button"
            className="learning-welcome__action learning-welcome__action--primary"
            onClick={() => onOpenProblem(starter.id)}
          >
            <PlayIcon aria-hidden="true" /> Start your first problem
          </button>
        ) : null}
        {onEnterOnboarding && starter ? (
          <button
            tabIndex={0}
            type="button"
            className="learning-welcome__action"
            onClick={() => onOpenProblem(starter.id)}
          >
            <PlayIcon aria-hidden="true" /> Start your first problem
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="learning-welcome__action"
          onClick={onEnterPlans}
        >
          <MapIcon aria-hidden="true" /> Open Practice
        </button>
        {mobileEnabled ? (
          <button
            tabIndex={0}
            type="button"
            className="learning-welcome__action"
            onClick={onEnterMobile}
          >
            <SmartphoneIcon aria-hidden="true" /> Open Swipe mode
          </button>
        ) : null}
      </div>
    </section>
  );
}
