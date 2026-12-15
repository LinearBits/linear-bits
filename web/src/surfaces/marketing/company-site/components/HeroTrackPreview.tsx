import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Brain, BriefcaseBusiness, CheckCircle2, Code2, Layers } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

type PreviewTabId = 'fullstack' | 'dsa' | 'career';

interface PreviewTab {
  readonly id: PreviewTabId;
  readonly label: string;
  readonly stat: string;
  readonly headline: string;
  readonly summary: string;
  readonly routePath: string;
  readonly ctaLabel: string;
  readonly icon: typeof Code2;
  readonly items: readonly { readonly title: string; readonly detail: string }[];
}

const PREVIEW_TABS: readonly PreviewTab[] = [
  {
    id: 'fullstack',
    label: 'Full Stack Hub',
    stat: '160 skills · 800 cards',
    headline: 'Frontend, Backend, Databases, Infra & AI/ML in one desk',
    summary:
      'Switch presets by role, drill 30-second theory Q&As, run incident debugging, and compare stacks side by side.',
    routePath: '/learn/tech',
    ctaLabel: 'Open Full-Stack Hub',
    icon: Layers,
    items: [
      { title: 'Frontend & Runtime', detail: 'React, TypeScript, CSS & browser internals' },
      { title: 'Backend & APIs', detail: 'Node, Go, Python, REST, gRPC, Auth & queues' },
      { title: 'Compare & ADRs', detail: '16 tech comparisons · 8 reference stacks · 6 roadmaps' },
    ],
  },
  {
    id: 'dsa',
    label: 'DSA & Memory',
    stat: '8 tracks · 467 specs',
    headline: 'Walk the Memory Room, then rebuild the code from recall',
    summary:
      'Every algorithm lives in a spatial scene with causal inference rules, Big O City districts, and spaced repetition.',
    routePath: '/learn/studio',
    ctaLabel: 'Open Coding Studio',
    icon: Brain,
    items: [
      { title: 'Pattern & Memory Rooms', detail: 'Two Sum, Sliding Window, BFS & DP scenes' },
      { title: 'Big O City & Palaces', detail: 'Explorable 3D memory districts under /learn/memory' },
      { title: 'System Design & Courses', detail: 'Go, Java, Python, Algorithms & System Design maps' },
    ],
  },
  {
    id: 'career',
    label: 'Career & Offer',
    stat: 'Search · Resumes · Pipeline',
    headline: 'Turn interview readiness directly into offers',
    summary:
      'Discover engineering roles, tailor ATS résumés, generate cover letters, track pipeline stages, and prep company loops.',
    routePath: '/jobs',
    ctaLabel: 'Open Career Hub',
    icon: BriefcaseBusiness,
    items: [
      { title: 'Company Loop Playbooks', detail: 'Junior, Mid & Senior interview rounds by company' },
      { title: 'Résumé Studio & Letters', detail: 'Structured versions + AI apply kit under /jobs' },
      { title: 'Pipeline & Interviews', detail: 'Track applications, inbox replies & live interviews' },
    ],
  },
];

/**
 * Interactive TechPrep-style preview card on the hero right column: lets
 * visitors preview Full Stack, DSA & Memory, and Career flow in one clean frame.
 */
export function HeroTrackPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTabId>('fullstack');
  const { appUrl } = useSession();
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<PreviewTabId, HTMLButtonElement | null>>>({});
  const tab = PREVIEW_TABS.find((t) => t.id === activeTab) ?? PREVIEW_TABS[0]!;
  const Icon = tab.icon;
  const targetHref = appUrl(tab.routePath);
  const tabId = (id: PreviewTabId) => `${baseId}-tab-${id}`;
  const panelId = (id: PreviewTabId) => `${baseId}-panel-${id}`;

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % PREVIEW_TABS.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (currentIndex - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = PREVIEW_TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = PREVIEW_TABS[nextIndex]!;
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <div
      className="glass blueprint relative overflow-hidden rounded-panel p-5 shadow-glass sm:p-6"
      data-testid="hero-track-preview"
    >
      <div className="relative z-10 flex flex-col gap-4">
        <div
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-edge bg-bg/60 p-1"
          role="tablist"
          aria-label="Tech Prep previews"
        >
          {PREVIEW_TABS.map((item, index) => {
            const selected = item.id === tab.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                id={tabId(item.id)}
                type="button"
                role="tab"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                aria-controls={panelId(item.id)}
                onClick={() => setActiveTab(item.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={cn(
                  'rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                  selected
                    ? 'bg-accent/20 text-accent shadow-sm ring-1 ring-accent/40'
                    : 'text-ink2 hover:text-ink',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          id={panelId(tab.id)}
          role="tabpanel"
          aria-labelledby={tabId(tab.id)}
          className="space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/35 bg-accent/15 text-accent">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-brand text-co-2xs uppercase tracking-widest text-accent">
                  {tab.stat}
                </p>
                <h2 className="mt-0.5 text-base font-bold leading-snug text-ink">{tab.headline}</h2>
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-ink2 sm:text-sm">{tab.summary}</p>

          <ul className="space-y-2">
            {tab.items.map((entry) => (
              <li
                key={entry.title}
                className="flex items-start gap-2.5 rounded-xl border border-edge bg-bg/45 px-3 py-2.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink">{entry.title}</div>
                  <div className="text-xs text-ink2">{entry.detail}</div>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-3">
            <a
              href={targetHref}
              {...newTabProps(targetHref)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              {tab.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={appUrl('/erp')}
              {...newTabProps(appUrl('/erp'))}
              className="text-xs text-ink3 transition-colors hover:text-ink2"
            >
              Also by LinearBits: Linear ERP →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
