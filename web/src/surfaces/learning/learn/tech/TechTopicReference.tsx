import { useEffect, useState, type RefObject } from 'react';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import type { PrepQuestion } from './prep/prepQuestions';
import type { TopicReviewCards } from './prep/topicReviewCards';
import { TechSkillGuideBody } from './TechSkillGuideBody';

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

/** The topic's reference sections with their own table of contents. */
export function TechTopicReference({
  skill,
  skillById,
  scrollRef,
  questions,
  cards,
  onGrade,
  onNavigate,
  onSelectRelated,
  onOpenQuestions,
}: {
  skill: TechSkillDef;
  skillById: ReadonlyMap<string, TechSkillDef>;
  scrollRef: RefObject<HTMLDivElement | null>;
  /** Recall questions to put among the sections. Empty where a study guide already asks them. */
  questions: readonly PrepQuestion[];
  cards: TopicReviewCards;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onNavigate: (href: string) => void;
  onSelectRelated: (id: string) => void;
  onOpenQuestions: () => void;
}) {
  const related = (skill.related ?? []).flatMap((r) => {
    const target = skillById.get(r.toId);
    return target ? [{ kind: r.kind, target }] : [];
  });
  const sections: { id: string; label: string }[] = [];
  if ((skill.whenToUse?.length ?? 0) > 0 || (skill.whenNot?.length ?? 0) > 0) {
    sections.push({ id: 'when', label: 'When to use' });
  }
  if ((skill.reviewPoints?.length ?? 0) > 0) sections.push({ id: 'remember', label: 'Remember' });
  if ((skill.pitfalls?.length ?? 0) > 0) sections.push({ id: 'pitfalls', label: 'Pitfalls' });
  if (questions.length > 0) sections.push({ id: 'interview', label: 'Check yourself' });
  if ((skill.cheatSheet?.length ?? 0) > 0)
    sections.push({ id: 'cheatsheet', label: 'Cheat sheet' });
  if ((skill.usageExamples?.length ?? 0) > 0) sections.push({ id: 'usage', label: 'Usage' });
  if ((skill.productionChecklist?.length ?? 0) > 0)
    sections.push({ id: 'checklist', label: 'Checklist' });
  if ((skill.incidentPlaybooks?.length ?? 0) > 0)
    sections.push({ id: 'incidents', label: 'Incidents' });
  if ((skill.courseLinks?.length ?? 0) > 0) sections.push({ id: 'courses', label: 'Courses' });
  if (related.length > 0) sections.push({ id: 'related', label: 'Related' });

  const activeSection = useScrollSpy(
    scrollRef,
    sections.map((s) => s.id),
  );

  return (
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
        questions={questions}
        cards={cards}
        onGrade={onGrade}
        onNavigate={onNavigate}
        onSelectRelated={onSelectRelated}
        onOpenQuestions={onOpenQuestions}
      />
    </>
  );
}
