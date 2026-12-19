import { BookOpen, Briefcase, Compass, GitCompareArrows, Layers } from 'lucide-react';
import { TECH_COMPARISONS } from '@linearbits/encyclopedia/comparisons';
import { REFERENCE_STACKS } from '@linearbits/encyclopedia/stacks';
import { CAREER_ROADMAPS } from '@linearbits/encyclopedia/roadmaps';
import type { TechSkillDef } from '@/content/techSkills.data';
import { TechSkillCourseBridges, TechSkillCourseLessons } from './TechEncyclopediaTools';

export function TechSkillDeepDivePanel({
  skill,
  jobsEnabled,
  onNavigate,
  onOpenMode,
}: {
  skill: TechSkillDef;
  jobsEnabled: boolean;
  onNavigate: (href: string) => void;
  onOpenMode: (mode: 'compare' | 'stacks' | 'roadmaps' | 'questions') => void;
}) {
  const comparisons = TECH_COMPARISONS.filter((c) => c.skillIds.includes(skill.id));
  const stacks = REFERENCE_STACKS.filter((s) => s.skillIds.includes(skill.id));
  const roadmaps = CAREER_ROADMAPS.filter((r) => r.skillIds.includes(skill.id));

  return (
    <div className="space-y-4">
      {skill.description ? (
        <section className="tech-wb-section">
          <div className="tech-wb-section__head">
            <h3 className="tech-wb-section__title">
              <BookOpen className="h-3.5 w-3.5 text-accent" aria-hidden />
              Technical Overview
            </h3>
          </div>
          <p className="m-0 text-sm leading-relaxed text-ink2">{skill.description}</p>
        </section>
      ) : null}

      <TechSkillCourseBridges skill={skill} onNavigate={onNavigate} />
      <TechSkillCourseLessons skillId={skill.id} onNavigate={onNavigate} />

      <div className="grid gap-3 md:grid-cols-3">
        <section className="tech-wb-section">
          <h3 className="tech-wb-section__title mb-2">
            <GitCompareArrows className="h-3.5 w-3.5 text-accent" aria-hidden />
            Comparisons ({comparisons.length})
          </h3>
          {comparisons.length === 0 ? (
            <p className="text-2xs text-ink3">No head-to-head comparison yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {comparisons.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onOpenMode('compare')}
                    className="text-left text-xs font-medium text-accent hover:underline"
                  >
                    {c.title} →
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tech-wb-section">
          <h3 className="tech-wb-section__title mb-2">
            <Layers className="h-3.5 w-3.5 text-accent" aria-hidden />
            Reference Stacks ({stacks.length})
          </h3>
          {stacks.length === 0 ? (
            <p className="text-2xs text-ink3">Not listed in a reference stack yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {stacks.map((st) => (
                <li key={st.id}>
                  <button
                    type="button"
                    onClick={() => onOpenMode('stacks')}
                    className="text-left text-xs font-medium text-accent hover:underline"
                  >
                    {st.title} →
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tech-wb-section">
          <h3 className="tech-wb-section__title mb-2">
            <Compass className="h-3.5 w-3.5 text-accent" aria-hidden />
            Career Roadmaps ({roadmaps.length})
          </h3>
          {roadmaps.length === 0 ? (
            <p className="text-2xs text-ink3">Not mapped to a roadmap track yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {roadmaps.map((rm) => (
                <li key={rm.id}>
                  <button
                    type="button"
                    onClick={() => onOpenMode('roadmaps')}
                    className="text-left text-xs font-medium text-accent hover:underline"
                  >
                    {rm.title} →
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {jobsEnabled ? (
        <section className="tech-wb-section flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-ink2">
            <Briefcase className="h-4 w-4 text-accent" aria-hidden />
            <span>
              Continue in <strong>Linear Jobs</strong> to browse {skill.name} roles or audit this
              skill on your résumé.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="tech-header-action"
              onClick={() => onNavigate(`/jobs/search?skills=${encodeURIComponent(skill.id)}`)}
            >
              Browse {skill.name} jobs →
            </button>
            <button
              type="button"
              className="tech-header-action"
              onClick={() => onNavigate('/jobs/resumes')}
            >
              Open Resume Studio →
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
