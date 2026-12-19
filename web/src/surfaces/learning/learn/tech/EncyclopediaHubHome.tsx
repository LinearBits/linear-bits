import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import { TechCommandGrid } from './TechCommandGrid';
import {
  TechHubModeBar,
  TechHubToolPanel,
  type EncyclopediaHubMode,
} from './TechEncyclopediaTools';
import { TechInterviewBank } from './TechInterviewBank';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';
import { useTechCopy } from './TechSkillDetail';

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

import type { TechPrepController } from './useTechPrepController';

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
  onSelect,
  onOpenStudyPack,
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
  onSelect: (id: string) => void;
  onOpenStudyPack: () => void;
  onOpenInterviewBank: (skillIds?: string[]) => void;
}) {
  const { copied, copy } = useTechCopy();
  return (
    <div className="w-full">
      <TechHubModeBar mode={hubMode} questionCount={questionCount} onModeChange={onHubModeChange} />
      {hubMode === 'questions' ? (
        <TechInterviewBank
          skills={skills}
          controller={controller}
          resumeMatches={resumeMatches}
          initialSkillIds={initialBankSkills}
          initialQuestionId={initialQuestionId}
          onSelectSkill={onSelect}
        />
      ) : hubMode !== 'browse' ? (
        <TechHubToolPanel
          mode={hubMode}
          skills={skills}
          onSelectSkill={onSelect}
          onCopyText={copy}
          copied={copied}
        />
      ) : (
        <TechCommandGrid
          skills={skills}
          categories={categories}
          controller={controller}
          resumeSkillIds={resumeSkillIds}
          onSelectSkill={onSelect}
          onOpenStudyPack={onOpenStudyPack}
          onOpenInterviewBank={onOpenInterviewBank}
        />
      )}
    </div>
  );
}
