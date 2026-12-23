import { useMemo, useState } from 'react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { countLabel } from '@/lib/utils/plural';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { TechSkillIcon } from '../TechSkillIcon';
import { RecallBar } from './RecallBar';
import { topicQuestionIds } from './prepQuestions';
import { topicGuideSummary } from './topicGuides';
import { countRecall, type TopicReviewCards } from './topicReviewCards';

const SHORT_LIST = 9;

/** The topics with a full study guide. The ones a learner has started come first. */
export function StudyGuideShelf({
  skills,
  cards,
  onOpen,
}: {
  skills: readonly TechSkillDef[];
  cards: TopicReviewCards;
  onOpen: (skillId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const guides = useMemo(
    () =>
      skills
        .flatMap((skill) => {
          const guide = topicGuideSummary(skill.id);
          if (!guide) return [];
          const counts = countRecall(topicQuestionIds(skill), cards);
          return [{ skill, guide, counts, started: counts.learning + counts.solid > 0 }];
        })
        .sort((a, b) => b.counts.due - a.counts.due || Number(b.started) - Number(a.started)),
    [skills, cards],
  );
  if (guides.length === 0) return null;
  const shown = expanded ? guides : guides.slice(0, SHORT_LIST);
  return (
    <section
      className="guide-shelf"
      aria-labelledby="guide-shelf-title"
      {...tourAnchor(TOUR_ANCHORS.techGuides)}
    >
      <h2 id="guide-shelf-title">Study guides</h2>
      <p>Learn a topic from first principles, then answer the questions interviewers ask.</p>
      <ul>
        {shown.map(({ skill, guide, counts, started }) => (
          <li key={skill.id}>
            <button
              tabIndex={0}
              type="button"
              aria-label={`${skill.name} study guide`}
              onClick={() => onOpen(skill.id)}
            >
              <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="sm" />
              <span className="guide-shelf__text">
                <span className="guide-shelf__name">{skill.name}</span>
                {started ? (
                  <RecallBar counts={counts} />
                ) : (
                  <span className="guide-shelf__facts">
                    {guide.concepts.length} concepts, {guide.minutes} min
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {guides.length > SHORT_LIST ? (
        <button
          tabIndex={0}
          type="button"
          className="topic-link"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? 'Show fewer' : `Show all ${countLabel(guides.length, 'guide')}`}
        </button>
      ) : null}
    </section>
  );
}
