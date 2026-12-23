import type { CSSProperties } from 'react';
import { BookmarkPlusIcon, CheckIcon, StarIcon } from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { countLabel } from '@/lib/utils/plural';
import { RecallBar } from './prep/RecallBar';
import { topicGuideSummary } from './prep/topicGuides';
import type { RecallCounts } from './prep/topicReviewCards';
import { TechSkillIcon, techSkillBrandColor } from './TechSkillIcon';
import type { TechPrepController } from './useTechPrepController';

export function TechTopicCard({
  skill,
  counts,
  controller,
  inPack,
  onResume,
  onOpen,
}: {
  skill: TechSkillDef;
  counts: RecallCounts;
  controller: TechPrepController;
  inPack: boolean;
  onResume: boolean;
  onOpen: () => void;
}) {
  const state = controller.skillStateById.get(skill.id);
  const starred = state?.starred ?? false;
  const mastery =
    state?.mastery === 'mastered'
      ? 'Mastered'
      : state?.mastery === 'studying'
        ? 'Studying'
        : undefined;
  return (
    <div
      className="tech-topic-card"
      style={{ '--tech-brand': techSkillBrandColor(skill.id) ?? 'var(--accent)' } as CSSProperties}
    >
      <button
        tabIndex={0}
        type="button"
        className="tech-topic-card__main"
        onClick={onOpen}
        aria-label={`Open ${skill.name}`}
      >
        <span className="tech-topic-card__top">
          <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="sm" />
          <span className="tech-topic-card__name">{skill.name}</span>
        </span>
        <span className="tech-topic-card__summary">{skill.summary}</span>
        <span className="tech-topic-card__meta">
          {counts.learning + counts.solid > 0 ? (
            <RecallBar counts={counts} />
          ) : (
            <span>
              {countLabel(counts.total, 'question')}
              {topicGuideSummary(skill.id) ? ', study guide' : ''}
            </span>
          )}
          {onResume ? <span data-tone="accent">On resume</span> : null}
          {mastery ? (
            <span data-tone={state?.mastery === 'mastered' ? 'good' : 'accent'}>{mastery}</span>
          ) : null}
        </span>
      </button>
      <div className="tech-topic-card__actions">
        <button
          tabIndex={0}
          type="button"
          className={`tech-topic-card__icon-btn ${inPack ? 'is-active' : ''}`}
          aria-pressed={inPack}
          aria-label={
            inPack ? `Remove ${skill.name} from Study Pack` : `Add ${skill.name} to Study Pack`
          }
          title={inPack ? 'In Study Pack' : 'Add to Study Pack'}
          onClick={() =>
            controller.toggleStudyPackItem({
              id: `skill:${skill.id}`,
              skillId: skill.id,
              kind: 'skill',
              label: skill.name,
            })
          }
        >
          {inPack ? (
            <CheckIcon className="size-4" aria-hidden />
          ) : (
            <BookmarkPlusIcon className="size-4" aria-hidden />
          )}
        </button>
        <button
          tabIndex={0}
          type="button"
          className={`tech-topic-card__icon-btn ${starred ? 'is-starred' : ''}`}
          aria-pressed={starred}
          aria-label={starred ? `Unstar ${skill.name}` : `Star ${skill.name}`}
          title={starred ? 'Starred' : 'Star'}
          onClick={() => controller.toggleSkillStar(skill.id)}
        >
          <StarIcon className={`size-4 ${starred ? 'fill-current' : ''}`} aria-hidden />
        </button>
      </div>
    </div>
  );
}
