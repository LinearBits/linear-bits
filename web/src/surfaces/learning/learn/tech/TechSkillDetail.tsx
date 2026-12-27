import { type CSSProperties, type RefObject } from 'react';
import {
  BookmarkCheckIcon,
  BookmarkPlusIcon,
  BriefcaseIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  FileTextIcon,
  Link2Icon,
  StarIcon,
} from 'lucide-react';
import { Button } from '@linearbits/design/ui/formControls';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { TechSkillIcon, techSkillBrandColor } from './TechSkillIcon';
import { TechInterviewTab } from './TechInterviewTab';
import { TechResumeSignalsPanel } from './TechResumeSignalsPanel';
import { TechSkillDeepDivePanel } from './TechSkillDeepDivePanel';
import { TechQuizAndFlashcardsPanel } from './TechQuizAndFlashcardsPanel';
import { TechCodeAndIncidentsPanel } from './TechCodeAndIncidentsPanel';
import { TechTopicReference } from './TechTopicReference';
import { useTechCopy } from './TechSkillDrills';
import { TECH_SKILL_TABS, type TechSkillTabId } from './techPrepModel';
import type { TechPrepController } from './useTechPrepController';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';
import type { TechPrepMastery, TechPrepRating } from '@/platform/api/techPrepApi';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';
import { interviewPrepQuestions, topicQuestionIds, type PrepQuestion } from './prep/prepQuestions';
import { DEFAULT_PREP_LENGTH, type PrepRun } from './prep/prepRoute';
import { RecallBar } from './prep/RecallBar';
import { TopicGuide } from './prep/TopicGuide';
import { useTopicGuide } from './prep/topicGuides';
import { countRecall, type TopicReviewCards } from './prep/topicReviewCards';

export { useTechCopy } from './TechSkillDrills';

export function TechSkillDetail({
  skill,
  allSkills,
  categoryById,
  skillById,
  readingOrder,
  scrollRef,
  activeTab,
  onTabChange,
  controller,
  cards,
  onGrade,
  onStartPrep,
  resumeMatch,
  focusQuestionId,
  focusConceptId,
  onSelectRelated,
  onOpenHubMode,
}: {
  skill: TechSkillDef;
  allSkills: readonly TechSkillDef[];
  categoryById: Map<string, TechSkillCategoryDef>;
  skillById: Map<string, TechSkillDef>;
  readingOrder: readonly TechSkillDef[];
  scrollRef: RefObject<HTMLDivElement | null>;
  activeTab: TechSkillTabId;
  onTabChange: (tab: TechSkillTabId) => void;
  controller: TechPrepController;
  cards: TopicReviewCards;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onStartPrep: (run: PrepRun) => void;
  resumeMatch?: ResumeSkillMatch | undefined;
  focusQuestionId?: string | undefined;
  focusConceptId?: string | undefined;
  onSelectRelated: (id: string) => void;
  onOpenHubMode?: ((mode: 'compare' | 'stacks' | 'roadmaps' | 'questions') => void) | undefined;
}) {
  const brand = techSkillBrandColor(skill.id);
  const { copied: linkCopied, copy: copyLink } = useTechCopy();
  const { copy: copyCode } = useTechCopy();
  const { navigateToAppUrl } = useWorkspaceNavigation();
  const jobsEnabled = useFeatureFlag('jobs');
  const skillState = controller.skillStateById.get(skill.id);
  const mastery: TechPrepMastery = skillState?.mastery ?? 'not_started';
  const starred = skillState?.starred ?? false;
  const inSkillPack = controller.studyPackItems.some((item) => item.id === `skill:${skill.id}`);
  const { status: guideStatus, guide, retry: retryGuide } = useTopicGuide(skill.id);
  const recall = countRecall(topicQuestionIds(skill), cards);
  const startPractice = () =>
    onStartPrep({
      kind: 'set',
      skillIds: [skill.id],
      length: DEFAULT_PREP_LENGTH,
      level: 'all',
    });

  const position = readingOrder.findIndex((s) => s.id === skill.id);
  const previous = position > 0 ? readingOrder[position - 1] : undefined;
  const next =
    position >= 0 && position < readingOrder.length - 1 ? readingOrder[position + 1] : undefined;

  return (
    <article
      className="tech-skill-detail"
      style={{ '--tech-brand': brand ?? 'var(--accent)' } as CSSProperties}
    >
      <header className="tech-skill-detail-header">
        <div className="tech-skill-detail-header__row">
          <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="lg" />
          <h2 className="tech-skill-detail-header__name">{skill.name}</h2>
          <div className="tech-skill-detail-header__actions">
            <button
              tabIndex={0}
              type="button"
              className="topic-icon-button"
              aria-pressed={starred}
              aria-label={starred ? 'Starred' : 'Star'}
              title={starred ? 'Remove star' : 'Star this topic'}
              onClick={() => controller.toggleSkillStar(skill.id)}
            >
              <StarIcon className={starred ? 'fill-current' : undefined} aria-hidden />
            </button>
            <button
              tabIndex={0}
              type="button"
              className="topic-icon-button"
              aria-pressed={inSkillPack}
              aria-label={inSkillPack ? 'In study pack' : 'Add to study pack'}
              title={inSkillPack ? 'Remove from study pack' : 'Add to study pack'}
              onClick={() =>
                controller.toggleStudyPackItem({
                  id: `skill:${skill.id}`,
                  skillId: skill.id,
                  kind: 'skill',
                  label: skill.name,
                })
              }
            >
              {inSkillPack ? <BookmarkCheckIcon aria-hidden /> : <BookmarkPlusIcon aria-hidden />}
            </button>
            <AddToBoardButton
              compact
              className="topic-icon-button"
              entity={{ kind: 'app', type: 'skill', id: skill.id, title: skill.name }}
            />
            <button
              tabIndex={0}
              type="button"
              className="topic-icon-button"
              aria-label={linkCopied ? 'Link copied' : 'Copy link'}
              title={linkCopied ? 'Link copied' : 'Copy link'}
              onClick={() => {
                void copyLink(typeof location === 'undefined' ? skill.id : location.href);
              }}
            >
              {linkCopied ? <CheckIcon aria-hidden /> : <Link2Icon aria-hidden />}
            </button>
            {jobsEnabled ? (
              <button
                tabIndex={0}
                type="button"
                className="topic-icon-button"
                aria-label={`Jobs that ask for ${skill.name}`}
                title={`Jobs that ask for ${skill.name}`}
                onClick={() =>
                  navigateToAppUrl(`/jobs/search?skills=${encodeURIComponent(skill.id)}`)
                }
              >
                <BriefcaseIcon aria-hidden />
              </button>
            ) : null}
            {skill.docsUrl ? (
              <a
                className="topic-icon-button"
                href={skill.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Docs: ${skill.name} (opens in a new tab)`}
                title={`${skill.name} documentation`}
              >
                <ExternalLinkIcon aria-hidden />
              </a>
            ) : null}
          </div>
        </div>
        <p className="tech-skill-detail-header__summary">{skill.summary}</p>
        <ul className="tech-skill-detail-header__facts">
          <li className="capitalize">{skill.kind}</li>
          {skill.categoryIds.map((cid) => (
            <li key={cid}>{categoryById.get(cid)?.title ?? cid}</li>
          ))}
          {(skill.aliases?.length ?? 0) > 0 ? (
            <li>Also called {skill.aliases!.slice(0, 4).join(', ')}</li>
          ) : null}
          {resumeMatch ? (
            <li className="is-accent">
              <FileTextIcon aria-hidden /> On your resume
            </li>
          ) : null}
        </ul>
        <div className="tech-mastery-bar">
          {recall.total > 0 ? (
            <>
              <Button variant="primary" size="sm" onClick={startPractice}>
                {recall.due > 0 ? `Review ${recall.due} due` : 'Practice for interviews'}
              </Button>
              <RecallBar counts={recall} />
            </>
          ) : null}
          <div className="tech-mastery-pills" role="group" aria-label={`Mastery for ${skill.name}`}>
            {(
              [
                { id: 'not_started', label: 'Not started' },
                { id: 'studying', label: 'Studying' },
                { id: 'mastered', label: 'Mastered' },
              ] as const
            ).map((opt) => (
              <button
                tabIndex={0}
                key={opt.id}
                type="button"
                aria-pressed={mastery === opt.id}
                className={mastery === opt.id ? `is-active is-${opt.id}` : undefined}
                onClick={() => controller.setSkillMastery(skill.id, opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div
        className="tech-folder-tabs"
        role="tablist"
        aria-label={`${skill.name} study modes`}
        onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
      >
        {TECH_SKILL_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tech-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="tech-tab-panel"
              tabIndex={active ? 0 : -1}
              className={`tech-folder-tab ${active ? 'is-active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
              {tab.id === 'theory' && recall.total > 0 ? (
                <span className="tech-folder-tab__count">{recall.total}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div id="tech-tab-panel" role="tabpanel" aria-labelledby={`tech-tab-${activeTab}`}>
        {guideStatus === 'loading' && activeTab !== 'practice' ? (
          <p role="status" className="topic-notice">
            Loading the {skill.name} guide…
          </p>
        ) : null}
        {guideStatus === 'error' && activeTab !== 'practice' ? (
          <p role="alert" className="topic-notice">
            The {skill.name} guide did not load.{' '}
            <button tabIndex={0} type="button" className="topic-link" onClick={retryGuide}>
              Try again
            </button>
          </p>
        ) : null}

        {activeTab === 'guide' && guide ? (
          <TopicGuide
            skill={skill}
            guide={guide}
            cards={cards}
            focusConceptId={focusConceptId}
            onGrade={onGrade}
            onPractice={startPractice}
          />
        ) : null}

        {activeTab === 'theory' && guideStatus !== 'loading' ? (
          <TechInterviewTab
            skill={skill}
            guide={guide}
            cards={cards}
            controller={controller}
            resumeMatch={resumeMatch}
            focusQuestionId={focusQuestionId}
            onGrade={onGrade}
            onPractice={startPractice}
          />
        ) : null}

        {activeTab === 'practice' ? (
          <div className="topic-practice">
            <TechQuizAndFlashcardsPanel
              key={`${controller.viewerScope}:${skill.id}:${controller.canProDrills ? 'pro' : 'free'}`}
              skill={skill}
              allSkills={allSkills}
              controller={controller}
            />
            <TechCodeAndIncidentsPanel
              skill={skill}
              allSkills={allSkills}
              controller={controller}
              onCopy={copyCode}
              onNavigate={navigateToAppUrl}
            />
          </div>
        ) : null}

        {(activeTab === 'guide' && (guideStatus === 'none' || guideStatus === 'error')) ||
        (activeTab === 'reference' && guide) ? (
          <TechTopicReference
            skill={skill}
            skillById={skillById}
            scrollRef={scrollRef}
            questions={guide ? [] : interviewPrepQuestions(skill)}
            cards={cards}
            onGrade={onGrade}
            onNavigate={navigateToAppUrl}
            onSelectRelated={onSelectRelated}
            onOpenQuestions={() => onTabChange('theory')}
          />
        ) : null}

        {activeTab === 'reference' ? (
          <div className="topic-reference">
            <TechResumeSignalsPanel
              skill={skill}
              resumeMatch={resumeMatch}
              jobsEnabled={jobsEnabled}
              onNavigate={navigateToAppUrl}
            />
            <TechSkillDeepDivePanel
              skill={skill}
              jobsEnabled={jobsEnabled}
              onNavigate={navigateToAppUrl}
              onOpenMode={(mode) => onOpenHubMode?.(mode)}
            />
          </div>
        ) : null}
      </div>

      {previous || next ? (
        <nav className="tech-skill-pager" aria-label="Browse skills">
          {previous ? (
            <button
              tabIndex={0}
              type="button"
              className="tech-skill-pager__link"
              aria-label={`Previous: ${previous.name}`}
              onClick={() => onSelectRelated(previous.id)}
            >
              <ChevronLeftIcon className="h-4 w-4 text-ink3" aria-hidden />
              <span>
                <span className="tech-skill-pager__eyebrow">Previous</span>
                <span className="tech-skill-pager__name">{previous.name}</span>
              </span>
            </button>
          ) : (
            <span />
          )}
          {next ? (
            <button
              tabIndex={0}
              type="button"
              className="tech-skill-pager__link tech-skill-pager__link--next"
              aria-label={`Next: ${next.name}`}
              onClick={() => onSelectRelated(next.id)}
            >
              <span>
                <span className="tech-skill-pager__eyebrow">Next</span>
                <span className="tech-skill-pager__name">{next.name}</span>
              </span>
              <ChevronRightIcon className="h-4 w-4 text-ink3" aria-hidden />
            </button>
          ) : null}
        </nav>
      ) : null}
    </article>
  );
}
