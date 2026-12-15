import {
  ArrowRight,
  Brain,
  BriefcaseBusiness,
  Building2,
  Code2,
  Compass,
  Layers,
} from 'lucide-react';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

interface TrackCardSpec {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly count: string;
  readonly summary: string;
  readonly href: string;
  readonly cta: string;
  readonly icon: typeof Layers;
}

const TRACK_CARDS: readonly TrackCardSpec[] = [
  {
    id: 'full-stack-hub',
    category: 'Full Stack & Infra',
    title: 'Full-Stack Tech Hub',
    count: '160 skills · 15 domains · 800 flashcards',
    summary:
      'Role presets for Frontend, Backend, Databases, Infra, and AI/ML with 30s TL;DR theory answers, incident drills, 16 comparisons, 8 stacks, and 6 roadmaps.',
    href: '/learn/tech',
    cta: 'Open Tech Hub',
    icon: Layers,
  },
  {
    id: 'dsa-studio',
    category: 'Algorithms & Coding',
    title: 'DSA & Coding Studio',
    count: '8 courses · live runner & debugger',
    summary:
      'Practice pattern-indexed Easy, Medium, and Hard coding rounds with multi-language playback, complexity analysis, and timed drills.',
    href: '/learn/studio',
    cta: 'Open Coding Studio',
    icon: Code2,
  },
  {
    id: 'memory-system',
    category: 'Visual Recall',
    title: 'Memory System',
    count: 'Big O City · Memory Rooms · Palaces',
    summary:
      'One unified home for Memory Rooms, Mind Maps, 3D Big O City districts, and Memory Palaces — turning algorithms into unforgettable physical scenes.',
    href: '/learn/memory',
    cta: 'Explore Memory System',
    icon: Brain,
  },
  {
    id: 'system-design',
    category: 'Architecture & Languages',
    title: 'System Design & Languages',
    count: 'HLD / LLD · Go, Java & Python',
    summary:
      'Master distributed architecture, ADR trade-offs, and micro-courses across Go, Java, and Python — plus CS & Math foundations tucked neatly under Courses.',
    href: '/learn/map/design',
    cta: 'Open System Design',
    icon: Compass,
  },
  {
    id: 'company-prep',
    category: 'Targeted Rounds',
    title: 'Company Loops & Study Plans',
    count: '14 company playbooks · Dojos',
    summary:
      'Follow role-calibrated company interview loops across Intern/New Grad, Mid-Level, and Senior tiers with adaptive study plans and recall dojos.',
    href: '/learn/plans',
    cta: 'Browse Company Loops',
    icon: Building2,
  },
  {
    id: 'career-flow',
    category: 'Land the Offer',
    title: 'Career, Résumés & Pipeline',
    count: 'Search · Résumés · Letters · Tracker',
    summary:
      'Move seamlessly from prep into applications: browse engineering roles, customize ATS résumés and cover letters, and track every interview round.',
    href: '/jobs',
    cta: 'Open Career Hub',
    icon: BriefcaseBusiness,
  },
];

/**
 * Core Tech Prep pillars presented in a TechPrep-style high-clarity grid.
 */
export function TrackShowcase() {
  const { appUrl } = useSession();

  return (
    <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {TRACK_CARDS.map((card, index) => {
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
                <p className="mt-1 font-brand text-xs text-primaryBright">{card.count}</p>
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
