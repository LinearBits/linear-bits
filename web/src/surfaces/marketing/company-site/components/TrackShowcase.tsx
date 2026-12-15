import {
  ArrowRight,
  Brain,
  BriefcaseBusiness,
  Building2,
  Code2,
  Compass,
  Layers,
} from 'lucide-react';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

interface TrackCardSpec {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly detail: string;
  readonly summary: string;
  readonly href: string;
  readonly cta: string;
  readonly icon: typeof Layers;
}

const COURSES: TrackCardSpec = {
  id: 'courses',
  category: 'Guided study',
  title: 'Courses',
  detail: 'Lessons and checkpoints',
  summary:
    'Choose a course, work through its lessons, and check your understanding with practice problems.',
  href: '/learn/map',
  cta: 'Browse courses',
  icon: Layers,
};

const FULL_STACK: TrackCardSpec = {
  id: 'full-stack-hub',
  category: 'Engineering skills',
  title: 'Full-Stack Hub',
  detail: 'Flashcards and interview questions',
  summary:
    'Review concepts from browser rendering to database indexing. Practice explaining a design choice or diagnosing an incident.',
  href: '/learn/tech',
  cta: 'Open Full-Stack Hub',
  icon: Layers,
};

const TRACK_CARDS: readonly TrackCardSpec[] = [
  {
    id: 'dsa-studio',
    category: 'Coding interviews',
    title: 'Code Studio',
    detail: 'Data structures and algorithms',
    summary:
      'Write a solution, step through the code, and check how much time and memory your approach uses.',
    href: '/learn/studio',
    cta: 'Open Code Studio',
    icon: Code2,
  },
  {
    id: 'memory-system',
    category: 'Visual learning',
    title: 'Memory System',
    detail: 'Memory Rooms and BigO City',
    summary:
      'Explore a scene that shows an algorithm in action. Use the objects in the room to remember the steps later.',
    href: '/learn/memory',
    cta: 'Explore Memory System',
    icon: Brain,
  },
  {
    id: 'system-design',
    category: 'Architecture',
    title: 'System Design',
    detail: 'High-level and low-level design',
    summary:
      'Break a system into components, decide how they communicate, and explain the trade-offs in your design.',
    href: '/learn/map/design',
    cta: 'Study system design',
    icon: Compass,
  },
  {
    id: 'company-prep',
    category: 'Company interviews',
    title: 'Practice',
    detail: 'Company guides and problem sets',
    summary:
      'Choose a target company or a problem set. Focus each practice session on the topics you need to review.',
    href: '/learn/plans',
    cta: 'Open Practice',
    icon: Building2,
  },
  {
    id: 'career-flow',
    category: 'Job search',
    title: 'Linear Jobs',
    detail: 'Résumés, cover letters, and application tracking',
    summary:
      'Find openings, tailor your application to each role, and keep track of interview dates and next steps.',
    href: '/jobs',
    cta: 'Open Linear Jobs',
    icon: BriefcaseBusiness,
  },
];

export function TrackShowcase() {
  const { appUrl } = useSession();
  const gate = useFeatureGate();
  const cards = [gate(['tech']) ? FULL_STACK : COURSES, ...TRACK_CARDS];

  return (
    <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {cards.map((card, index) => {
        const Icon = card.icon;
        const href = appUrl(card.href);
        return (
          <Reveal key={card.id} index={index}>
            <GlassCard className="flex h-full flex-col justify-between p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-brand text-co-2xs uppercase tracking-widest text-accent">
                    {card.category}
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-edge bg-bg/60 text-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-bold text-ink">{card.title}</h3>
                <p className="mt-1 font-brand text-xs text-primaryBright">{card.detail}</p>
                <p className="mt-3 text-sm leading-relaxed text-ink2">{card.summary}</p>
              </div>
              <div className="mt-5 border-t border-edge pt-4">
                <a
                  href={href}
                  {...newTabProps(href)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink transition-colors hover:text-accent"
                >
                  {card.cta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </GlassCard>
          </Reveal>
        );
      })}
    </div>
  );
}
