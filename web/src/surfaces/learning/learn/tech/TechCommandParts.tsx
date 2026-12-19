import type { TechSkillDef } from '@/content/techSkills.data';
import { TechSkillIcon } from './TechSkillIcon';
import type { TechPrepController } from './useTechPrepController';

export type GridViewMode = 'grouped' | 'table' | 'flat' | 'resume' | 'starred' | 'progress';
export type FlatSortMode = 'az' | 'za' | 'practiced';

export function TechCommandTable({
  skills,
  controller,
  resumeSkillIds,
  onSelectSkill,
  onOpenInterviewBank,
}: {
  skills: readonly TechSkillDef[];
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
            <th>Skill</th>
            <th>Kind</th>
            <th>Latency</th>
            <th>Ops</th>
            <th>Qs</th>
            <th>Readiness</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill) => {
            const st = controller.skillStateById.get(skill.id);
            const mastered = st?.mastery === 'mastered';
            const onResume = Boolean(resumeSkillIds?.has(skill.id));
            const qCount = skill.interviewQuestions?.length ?? skill.interviewAngles?.length ?? 0;
            const curated = skill.interviewQuestions?.some((q) => q.source === 'curated') ?? false;
            return (
              <tr key={skill.id} className={onResume ? 'is-on-resume' : undefined}>
                <td>
                  <button
                    type="button"
                    onClick={() => onSelectSkill(skill.id)}
                    className="flex items-center gap-2 text-left font-medium text-ink hover:text-accent"
                  >
                    <TechSkillIcon skillId={skill.id} lucideName={skill.icon} size="xs" />
                    <span className="truncate">{skill.name}</span>
                    {onResume ? <span className="tech-cmdk-badge is-accent">CV</span> : null}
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
                  {qCount}
                  {curated ? <span className="ml-0.5 text-accent">★</span> : null}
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
                        type="button"
                        onClick={() => onOpenInterviewBank([skill.id])}
                        className="tech-chip-btn"
                      >
                        Drill Qs
                      </button>
                    ) : null}
                    <button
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

export function MasteryRing({ percent, mastered }: { percent: number; mastered: boolean }) {
  const radius = 10;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, percent)) / 100) * circumference;
  return (
    <svg
      className={`tech-mastery-ring ${mastered ? 'is-mastered' : ''}`}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <circle className="tech-mastery-ring__track" cx="12" cy="12" r={radius} />
      <circle
        className="tech-mastery-ring__fill"
        cx="12"
        cy="12"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  );
}
