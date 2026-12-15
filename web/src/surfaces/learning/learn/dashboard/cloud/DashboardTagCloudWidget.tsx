import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { FocusArea } from '../learningInsights';
import { LearnWidget } from '../widgets/LearnWidget';
import { buildLearnerTagCloud, TopicTagCloud } from './TopicTagCloud';

export interface DashboardTagCloudWidgetProps {
  catalog: Catalog;
  progress: ProgressData;
  focusAreas?: readonly FocusArea[];
  onOpenProblem?: (id: string) => void;
  onFilterCatalog?: (tag: string) => void;
}

export function DashboardTagCloudWidget({
  catalog,
  progress,
  focusAreas,
  onOpenProblem,
  onFilterCatalog,
}: DashboardTagCloudWidgetProps) {
  // The featured problem is a launcher, so it must be one this viewer can open.
  const isPracticeBlocked = useIsPracticeBlocked();
  const items = useMemo(() => {
    return buildLearnerTagCloud(catalog, progress, focusAreas, (id) => !isPracticeBlocked(id));
  }, [catalog, progress, focusAreas, isPracticeBlocked]);

  const masteredCount = useMemo(() => items.filter((i) => i.tone === 'mastered').length, [items]);

  return (
    <LearnWidget
      id="tag-cloud"
      title="Topic & Pattern Tag Cloud"
      stat={`${masteredCount}/${items.length} mastered`}
      className="dashboard-tag-cloud-widget"
    >
      <TopicTagCloud
        items={items}
        isPro
        onSelectTag={(tag) => onFilterCatalog?.(tag.id)}
        {...(onOpenProblem !== undefined ? { onOpenProblem } : {})}
      />
    </LearnWidget>
  );
}
