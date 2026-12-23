import type { TechSkillDef } from '@/content/techSkills.data';
import { TechSkillIcon } from './TechSkillIcon';
import type { RecallCounts } from './prep/topicReviewCards';
import type { TechPrepController } from './useTechPrepController';

export type GridViewMode = 'grouped' | 'table' | 'flat' | 'resume' | 'starred' | 'progress';
export type FlatSortMode = 'az' | 'za' | 'practiced';

export function TechCommandTable({
  skills,
  recallBySkill,
  controller,
  resumeSkillIds,
  onSelectSkill,
  onOpenInterviewBank,
}: {
  skills: readonly TechSkillDef[];
  recallBySkill: ReadonlyMap<string, RecallCounts>;
  controller: TechPrepController;
  resumeSkillIds?: ReadonlySet<string> | undefined;
  onSelectSkill: (id: string) => void;
  onOpenInterviewBank?: ((skillIds?: string[]) => void) | undefined;
}) {
  return (
    <div className="tech-wb-table-wrap">
      <table className="tech-wb-table">
        <thead>
          <tr>
            <th>Topic</th>
            <th>Kind</th>
            <th>Latency</th>
            <th>Operations</th>
            <th>Questions</th>
            <th>Status</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill) => {
            const st = controller.skillStateById.get(skill.id);
            const mastered = st?.mastery === 'mastered';
            const onResume = Boolean(resumeSkillIds?.has(skill.id));
            return (
              <tr key={skill.id} className={onResume ? 'is-on-resume' : undefined}>
                <td>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onSelectSkill(skill.id)}
                    className="flex items-center gap-2 text-left font-medium text-ink hover:text-accent"
                  >
                    <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="xs" />
                    <span className="truncate">{skill.name}</span>
                    {onResume ? <span className="tech-cmdk-badge is-accent">On resume</span> : null}
                  </button>
                </td>
                <td>
                  <span className="tech-facet tech-facet--compact">{skill.kind}</span>
                </td>
                <td className="font-mono text-2xs text-ink3">
                  {skill.scaleProfile?.latencyTier ?? '—'}
                </td>
                <td className="font-mono text-2xs text-ink3">
                  {skill.scaleProfile?.opsComplexity ?? '—'}
                </td>
                <td className="font-mono text-2xs text-ink2">
                  {recallBySkill.get(skill.id)?.total ?? 0}
                </td>
                <td>
                  <span
                    className={`text-2xs font-medium ${mastered ? 'text-good' : st?.mastery === 'studying' ? 'text-accent' : 'text-ink3'}`}
                  >
                    {mastered
                      ? 'Mastered'
                      : st?.mastery === 'studying'
                        ? 'Studying'
                        : 'Not started'}
                  </span>
                </td>
                <td className="text-right">
                  <div className="inline-flex items-center gap-1">
                    {onOpenInterviewBank ? (
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => onOpenInterviewBank([skill.id])}
                        className="tech-chip-btn"
                      >
                        Questions
                      </button>
                    ) : null}
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onSelectSkill(skill.id)}
                      className="tech-chip-btn"
                    >
                      Open
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
