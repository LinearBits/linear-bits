import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import { TechCommandGrid } from './TechCommandGrid';
import { TechHubToolPanel } from './TechEncyclopediaTools';
import { TechHubModeBar, type EncyclopediaHubMode } from './TechHubModeBar';
import { TechInterviewBank } from './TechInterviewBank';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';
import { useTechCopy } from './TechSkillDetail';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { PrepHome } from './prep/PrepHome';
import { PrepSession } from './prep/PrepSession';
import { dueByTopic, type PrepQuestion } from './prep/prepQuestions';
import type { PrepRun } from './prep/prepRoute';
import type { TopicReviewCards } from './prep/topicReviewCards';
import type { TechPrepController } from './useTechPrepController';

/** Place a skill under every category it belongs to (not just the primary). */
export function groupByCategory(
  skills: readonly TechSkillDef[],
  categories: readonly TechSkillCategoryDef[],
): { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] }[] {
  const byCat = new Map<string, TechSkillDef[]>();
  const other: TechSkillDef[] = [];
  const seenInCat = new Map<string, Set<string>>();
  for (const s of skills) {
    if (!s.categoryIds.length) {
      other.push(s);
      continue;
    }
    for (const cat of s.categoryIds) {
      const seen = seenInCat.get(cat) ?? new Set<string>();
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      seenInCat.set(cat, seen);
      const list = byCat.get(cat) ?? [];
      list.push(s);
      byCat.set(cat, list);
    }
  }
  const out: { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] }[] = [];
  for (const category of categories) {
    const items = byCat.get(category.id);
    if (items && items.length) out.push({ category, items });
  }
  if (other.length) out.push({ category: undefined, items: other });
  return out;
}

export function EncyclopediaHubHome({
  skills,
  categories,
  questionCount,
  hubMode,
  onHubModeChange,
  controller,
  resumeMatches,
  resumeSkillIds,
  initialBankSkills,
  initialQuestionId,
  skillById,
  cards,
  cardsSettled,
  prepRun,
  onGrade,
  onStartPrep,
  onExitPrep,
  onOpenConcept,
  onSelect,
  onOpenInterviewBank,
}: {
  skills: readonly TechSkillDef[];
  categories: readonly TechSkillCategoryDef[];
  questionCount: number;
  hubMode: EncyclopediaHubMode;
  onHubModeChange: (next: EncyclopediaHubMode) => void;
  controller: TechPrepController;
  resumeMatches: ReadonlyMap<string, ResumeSkillMatch>;
  resumeSkillIds: ReadonlySet<string>;
  initialBankSkills: readonly string[];
  initialQuestionId?: string | undefined;
  skillById: ReadonlyMap<string, TechSkillDef>;
  cards: TopicReviewCards;
  /** The learner's saved schedule has loaded. */
  cardsSettled: boolean;
  /** The practice session on screen, if one is running. */
  prepRun: PrepRun | null;
  onGrade: (question: Pick<PrepQuestion, 'id' | 'skillId'>, rating: TechPrepRating) => void;
  onStartPrep: (run: PrepRun) => void;
  onExitPrep: () => void;
  onOpenConcept: (skillId: string, conceptId: string) => void;
  onSelect: (id: string) => void;
  onOpenInterviewBank: (skillIds?: string[]) => void;
}) {
  const { copied, copy } = useTechCopy();
  if (hubMode === 'prep' && prepRun) {
    return (
      <PrepSession
        run={prepRun}
        skillById={skillById}
        cards={cards}
        settled={cardsSettled}
        onGrade={onGrade}
        onExit={onExitPrep}
        onOpenConcept={onOpenConcept}
      />
    );
  }
  const dueTopics = cardsSettled ? dueByTopic(cards, skillById) : [];
  const dueCount = dueTopics.reduce((sum, topic) => sum + topic.due, 0);
  return (
    <div className="w-full">
      <TechHubModeBar
        mode={hubMode}
        questionCount={questionCount}
        dueCount={dueCount}
        onModeChange={onHubModeChange}
      />
      {hubMode === 'prep' ? (
        <PrepHome
          key={initialBankSkills.join()}
          skills={skills}
          skillById={skillById}
          cards={cards}
          settled={cardsSettled}
          initialSkillIds={initialBankSkills}
          resumeSkillIds={resumeSkillIds}
          onStart={onStartPrep}
          onOpenSkill={onSelect}
        />
      ) : hubMode === 'questions' ? (
        <TechInterviewBank
          skills={skills}
          controller={controller}
          resumeMatches={resumeMatches}
          initialSkillIds={initialBankSkills}
          initialQuestionId={initialQuestionId}
          cards={cards}
          onGrade={onGrade}
          onSelectSkill={onSelect}
        />
      ) : hubMode !== 'browse' ? (
        <TechHubToolPanel
          mode={hubMode}
          skills={skills}
          onSelectSkill={onSelect}
          onCopyText={(text) => void copy(text)}
          copied={copied}
        />
      ) : (
        <TechCommandGrid
          skills={skills}
          categories={categories}
          controller={controller}
          cards={cards}
          dueTopics={dueTopics}
          resumeSkillIds={resumeSkillIds}
          onReviewDue={() => onStartPrep({ kind: 'due' })}
          onSelectSkill={onSelect}
          onOpenInterviewBank={onOpenInterviewBank}
        />
      )}
    </div>
  );
}
