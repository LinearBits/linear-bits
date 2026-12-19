import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import {
  BookmarkPlus,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Link2,
  Star,
} from 'lucide-react';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { enrichTechSkillWithAuthoredExtras } from '@/content/techSkillExtras';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import { TechSkillIcon, TechCategoryIcon, techSkillBrandColor } from './TechSkillIcon';
import { TechSkillScaleStrip } from './TechEncyclopediaTools';
import { TechTheoryPanel } from './TechTheoryPanel';
import { TechResumeSignalsPanel } from './TechResumeSignalsPanel';
import { TechSkillDeepDivePanel } from './TechSkillDeepDivePanel';
import { TechQuizAndFlashcardsPanel } from './TechQuizAndFlashcardsPanel';
import { TechCodeAndIncidentsPanel } from './TechCodeAndIncidentsPanel';
import { TechSkillGuideBody } from './TechSkillGuideBody';
import { useTechCopy } from './TechSkillDrills';
import { TECH_SKILL_TABS, type TechSkillTabId } from './techPrepModel';
import type { TechPrepController } from './useTechPrepController';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';
import type { TechPrepMastery } from '@/platform/api/techPrepApi';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';

export { useTechCopy } from './TechSkillDrills';

type DetailSection = { id: string; label: string };

function useScrollSpy(scrollRef: RefObject<HTMLDivElement | null>, sectionIds: string[]): string {
  const key = sectionIds.join(',');
  const [active, setActive] = useState(sectionIds[0] ?? '');
  useEffect(() => {
    const root = scrollRef.current;
    const ids = key ? key.split(',') : [];
    if (!root || ids.length === 0 || typeof root.getBoundingClientRect !== 'function') return;
    const cache = new Map<string, Element>();
    const elementFor = (id: string) => {
      const cached = cache.get(id);
      if (cached?.isConnected) return cached;
      const el = root.querySelector(`#tech-${id}`);
      if (el) cache.set(id, el);
      return el;
    };
    const sync = () => {
      const rootTop = root.getBoundingClientRect().top;
      let current = ids[0]!;
      for (const id of ids) {
        const el = elementFor(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top - rootTop <= 96) current = id;
      }
      setActive((prev) => (prev === current ? prev : current));
    };
    const frame = createAnimationFrameScheduler(sync);
    frame.schedule();
    root.addEventListener('scroll', frame.schedule, { passive: true });
    return () => {
      root.removeEventListener('scroll', frame.schedule);
      frame.cancel();
    };
  }, [scrollRef, key]);
  return active;
}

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
  resumeMatch,
  focusQuestionId,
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
  resumeMatch?: ResumeSkillMatch | undefined;
  focusQuestionId?: string | undefined;
  onSelectRelated: (id: string) => void;
  onOpenHubMode?: ((mode: 'compare' | 'stacks' | 'roadmaps' | 'questions') => void) | undefined;
}) {
  const brand = techSkillBrandColor(skill.id);
  const { copied: linkCopied, copy: copyLink } = useTechCopy();
  const { navigateToAppUrl } = useWorkspaceNavigation();
  const jobsEnabled = useFeatureFlag('jobs');
  const skillState = controller.skillStateById.get(skill.id);
  const mastery: TechPrepMastery = skillState?.mastery ?? 'not_started';
  const starred = skillState?.starred ?? false;
  const inSkillPack = controller.studyPackItems.some((item) => item.id === `skill:${skill.id}`);
  const qCount = skill.interviewQuestions?.length ?? skill.interviewAngles?.length ?? 0;
  const practicedQCount = (skill.interviewQuestions ?? []).filter((q) =>
    controller.isQuestionPracticed(skill.id, q.id),
  ).length;
  const related = (skill.related ?? []).flatMap((r) => {
    const target = skillById.get(r.toId);
    return target ? [{ kind: r.kind, target }] : [];
  });
  const sections: DetailSection[] = [];
  if ((skill.whenToUse?.length ?? 0) > 0 || (skill.whenNot?.length ?? 0) > 0) {
    sections.push({ id: 'when', label: 'When to use' });
  }
  if ((skill.reviewPoints?.length ?? 0) > 0) sections.push({ id: 'remember', label: 'Remember' });
  if ((skill.pitfalls?.length ?? 0) > 0) sections.push({ id: 'pitfalls', label: 'Pitfalls' });
  if ((skill.interviewAngles?.length ?? 0) > 0)
    sections.push({ id: 'interview', label: 'Interview' });
  if ((skill.cheatSheet?.length ?? 0) > 0)
    sections.push({ id: 'cheatsheet', label: 'Cheat sheet' });
  if ((skill.usageExamples?.length ?? 0) > 0) sections.push({ id: 'usage', label: 'Usage' });
  const enrichedSkill = enrichTechSkillWithAuthoredExtras(skill);
  if ((skill.productionChecklist?.length ?? 0) > 0)
    sections.push({ id: 'checklist', label: 'Checklist' });
  if ((enrichedSkill.incidentPlaybooks?.length ?? 0) > 0)
    sections.push({ id: 'incidents', label: 'Incidents' });
  if ((enrichedSkill.courseLinks?.length ?? 0) > 0)
    sections.push({ id: 'courses', label: 'Courses' });
  if (related.length > 0) sections.push({ id: 'related', label: 'Related' });

  const activeSection = useScrollSpy(
    scrollRef,
    sections.map((s) => s.id),
  );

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
          <div className="min-w-0 flex-1">
            <h2 className="tech-skill-detail-header__name">{skill.name}</h2>
            <p className="tech-skill-detail-header__summary">{skill.summary}</p>
          </div>
          <div className="tech-skill-detail-header__actions">
            <button
              type="button"
              className={`tech-header-action ${starred ? 'is-accent-active' : ''}`}
              aria-pressed={starred}
              onClick={() => controller.toggleSkillStar(skill.id)}
            >
              <Star className={`h-3 w-3 ${starred ? 'fill-current' : ''}`} />
              {starred ? 'Starred' : 'Star'}
            </button>
            <button
              type="button"
              className={`tech-header-action ${inSkillPack ? 'is-accent-active' : ''}`}
              aria-pressed={inSkillPack}
              onClick={() =>
                controller.toggleStudyPackItem({
                  id: `skill:${skill.id}`,
                  skillId: skill.id,
                  kind: 'skill',
                  label: skill.name,
                })
              }
            >
              {inSkillPack ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
              {inSkillPack ? 'In pack' : '+ Pack'}
            </button>
            {jobsEnabled ? (
              <button
                type="button"
                className="tech-header-action"
                onClick={() =>
                  navigateToAppUrl(`/jobs/search?skills=${encodeURIComponent(skill.id)}`)
                }
              >
                <Briefcase className="h-3 w-3" />
                Jobs
              </button>
            ) : null}
            {skill.docsUrl ? (
              <a
                href={skill.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tech-header-action"
              >
                Docs
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            <button
              type="button"
              className="tech-header-action"
              onClick={() => copyLink(typeof location === 'undefined' ? skill.id : location.href)}
            >
              {linkCopied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              {linkCopied ? 'Copied' : 'Copy link'}
            </button>
            <AddToBoardButton
              entity={{ kind: 'app', type: 'skill', id: skill.id, title: skill.name }}
            />
          </div>
        </div>
        <div className="tech-skill-detail-header__facets">
          <span className="tech-facet tech-facet--kind">{skill.kind}</span>
          {resumeMatch ? (
            <span className="tech-cmdk-badge is-accent inline-flex items-center gap-1">
              <FileText className="h-2.5 w-2.5" aria-hidden />
              On your resume
            </span>
          ) : null}
          {skill.categoryIds.map((cid) => {
            const cat = categoryById.get(cid);
            return (
              <span key={cid} className="tech-facet">
                <TechCategoryIcon lucideName={cat?.icon} size="2xs" />
                {cat?.title ?? cid}
              </span>
            );
          })}
          {(skill.aliases?.length ?? 0) > 0 && (
            <span className="tech-facet tech-facet--alias">
              aka {skill.aliases!.slice(0, 4).join(' · ')}
            </span>
          )}
        </div>
        <TechSkillScaleStrip skill={skill} />
        <div className="tech-mastery-bar">
          <span className="text-2xs font-semibold uppercase tracking-wide text-ink3">
            Readiness
          </span>
          <div className="tech-mastery-pills" role="group" aria-label={`Mastery for ${skill.name}`}>
            {(
              [
                { id: 'not_started', label: 'Not started' },
                { id: 'studying', label: 'Studying' },
                { id: 'mastered', label: 'Mastered' },
              ] as const
            ).map((opt) => (
              <button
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
          {controller.statsBySkill[skill.id] ? (
            <span className="ml-auto font-mono text-2xs text-ink3">
              Quiz best: {controller.statsBySkill[skill.id]!.bestScorePct}%
            </span>
          ) : null}
        </div>
      </header>

      <div className="tech-folder-tabs" role="tablist" aria-label={`${skill.name} study modes`}>
        {TECH_SKILL_TABS.map((tab) => {
          const active = activeTab === tab.id;
          const label =
            tab.id === 'theory' && qCount > 0
              ? `${tab.label} (${practicedQCount}/${qCount})`
              : tab.label;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`tech-folder-tab ${active ? 'is-active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'resume' ? (
        <div className="mt-4">
          <TechResumeSignalsPanel
            skill={skill}
            resumeMatch={resumeMatch}
            jobsEnabled={jobsEnabled}
            onNavigate={navigateToAppUrl}
          />
        </div>
      ) : activeTab === 'theory' ? (
        <div className="mt-4">
          <TechTheoryPanel
            skill={skill}
            controller={controller}
            resumeMatch={resumeMatch}
            focusQuestionId={focusQuestionId}
          />
        </div>
      ) : activeTab === 'drill' ? (
        <div className="mt-4">
          <TechQuizAndFlashcardsPanel
            key={`${controller.viewerScope}:${skill.id}:${controller.canProDrills ? 'pro' : 'free'}`}
            skill={skill}
            allSkills={allSkills}
            controller={controller}
          />
        </div>
      ) : activeTab === 'practice' ? (
        <div className="mt-4">
          <TechCodeAndIncidentsPanel
            skill={skill}
            allSkills={allSkills}
            controller={controller}
            onCopy={copyLink}
            onNavigate={navigateToAppUrl}
          />
        </div>
      ) : activeTab === 'deep' ? (
        <div className="mt-4">
          <TechSkillDeepDivePanel
            skill={skill}
            jobsEnabled={jobsEnabled}
            onNavigate={navigateToAppUrl}
            onOpenMode={(mode) => onOpenHubMode?.(mode)}
          />
        </div>
      ) : (
        <>
          {sections.length >= 3 ? (
            <nav aria-label="On this page" className="tech-skill-toc">
              {sections.map((s) => (
                <a
                  key={s.id}
                  href={`#tech-${s.id}`}
                  aria-current={activeSection === s.id ? 'true' : undefined}
                  className={activeSection === s.id ? 'is-active' : undefined}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    const target = scrollRef.current?.querySelector<HTMLElement>(`#tech-${s.id}`);
                    if (!target) return;
                    event.preventDefault();
                    target.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
                    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
                    target.focus({ preventScroll: true });
                  }}
                >
                  {s.label}
                </a>
              ))}
            </nav>
          ) : null}

          <TechSkillGuideBody
            skill={skill}
            related={related}
            controller={controller}
            onNavigate={navigateToAppUrl}
            onSelectRelated={onSelectRelated}
            onOpenTab={onTabChange}
          />
        </>
      )}

      {previous || next ? (
        <nav className="tech-skill-pager" aria-label="Browse skills">
          {previous ? (
            <button
              type="button"
              className="tech-skill-pager__link"
              aria-label={`Previous: ${previous.name}`}
              onClick={() => onSelectRelated(previous.id)}
            >
              <ChevronLeft className="h-4 w-4 text-ink3" aria-hidden />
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
              type="button"
              className="tech-skill-pager__link tech-skill-pager__link--next"
              aria-label={`Next: ${next.name}`}
              onClick={() => onSelectRelated(next.id)}
            >
              <span>
                <span className="tech-skill-pager__eyebrow">Next</span>
                <span className="tech-skill-pager__name">{next.name}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-ink3" aria-hidden />
            </button>
          ) : null}
        </nav>
      ) : null}
    </article>
  );
}
